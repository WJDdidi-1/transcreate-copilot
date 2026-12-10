import { browser } from "wxt/browser";
import { GARBLED_OUTPUT_NOTICE, isGarbledOutput } from "@transcreate/core";
import type {
  LocalModelCacheClearResult,
  LocalModelProgress,
  LocalModelStatus,
  LocalModelTestResult,
} from "../../lib/engine-contract";
import {
  DEFAULT_LOCAL_MODEL_ID,
  deviceOrder,
  dtypeForDevice,
  fallbackDevice,
  pipelineOptions,
  releasePipeline,
  transformersCacheNames,
  type LocalModelDevice,
  type LocalModelDtype,
  type PipelineSlot,
} from "../../lib/local-model";

/**
 * Offscreen host for the optional local ONNX model.
 *
 * Manifest V3 service workers have no DOM, WebGPU adapter, or WASM execution
 * context, so `@huggingface/transformers` runs here instead. The library is
 * imported lazily: opening settings only checks the cache, and no model code is
 * pulled in until the first rewrite, download, or explicit test.
 *
 * The ONNX runtime files live in the extension package (`/onnx/`), copied from
 * onnxruntime-web at build time. `wasmPaths` points there so the asyncify
 * module is imported from chrome-extension:// instead of a CDN.
 */

type TransformersModule = typeof import("@huggingface/transformers");
type TextGenerator = ((
  input: unknown,
  options?: Record<string, unknown>,
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

interface LoadedGenerator {
  generator: TextGenerator;
  device: LocalModelDevice;
  /** The q8 dtype passed to `pipeline()` for this backend. */
  dtype: LocalModelDtype;
  modelId: string;
  /** Releases the pipeline's execution provider and buffers. */
  dispose?: () => Promise<void> | void;
}

const CACHE_NAME = "transformers-cache";
const DEFAULT_MODEL_ID = DEFAULT_LOCAL_MODEL_ID;
const OFFSCREEN_TARGET = "offscreen";
const TEST_PROMPT =
  "Reply with one short, friendly sentence that confirms the local model is working.";

/**
 * Decoding options that keep a 0.5B chat model on-topic. `return_full_text` is
 * false so only the assistant continuation is returned, and the low temperature
 * plus repetition penalty stop the small model from drifting into symbol noise.
 */
const GENERATION_OPTIONS = {
  max_new_tokens: 256,
  do_sample: true,
  temperature: 0.4,
  top_p: 0.9,
  repetition_penalty: 1.15,
  return_full_text: false,
} as const;

interface OffscreenError {
  message: string;
  /** Lets callers tell unusable model output from a network/runtime failure. */
  code?: "garbled" | "unknown";
}

function garbledError(): Error & { code: "garbled" } {
  return Object.assign(new Error(GARBLED_OUTPUT_NOTICE), { code: "garbled" as const });
}

function errorCode(error: unknown): "garbled" | "unknown" {
  return typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "garbled"
    ? "garbled"
    : "unknown";
}

/**
 * One slot owns the live pipeline. Keeping the promise and its model id beside
 * the entry lets a cache clear or a WebGPU→WASM retry release all three in one
 * place, so two backends are never resident at once.
 */
const slot: PipelineSlot<LoadedGenerator> = {
  loaded: null,
  loadingPromise: null,
  loadingModelId: null,
};

/** Device that worked for this session, reused when the pipeline is rebuilt. */
let sessionDevice: LocalModelDevice | null = null;
let lastError: string | undefined;
let progress: LocalModelProgress = { status: "idle", stage: "idle" };

function publish(patch: Partial<LocalModelProgress>): void {
  progress = { ...progress, ...patch };
  try {
    void browser.runtime
      .sendMessage({ type: "local-model:progress", progress })
      .catch(() => undefined);
  } catch {
    // No receiver is fine; the status call still returns the latest snapshot.
  }
}

async function hasWebGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<unknown> } }).gpu;
    if (!gpu || typeof gpu.requestAdapter !== "function") {
      return false;
    }
    const adapter = await gpu.requestAdapter();
    return adapter !== null && adapter !== undefined;
  } catch {
    return false;
  }
}

/** Resolve a packaged extension URL without relying on a global `chrome` type. */
function extensionUrl(path: string): string {
  const runtime = (
    globalThis as {
      chrome?: { runtime?: { getURL?: (path: string) => string } };
    }
  ).chrome?.runtime;
  if (runtime?.getURL) {
    return runtime.getURL(path);
  }
  return (browser.runtime.getURL as (path: string) => string)(path);
}

/**
 * Point the ONNX runtime at the packaged files and remove every network/thread
 * fallback. Without the explicit local `wasmPaths`, the runtime tries to
 * dynamically import the module from the extension root (or the CDN), which is
 * exactly the `Failed to fetch dynamically imported module` failure.
 */
function configureOnnxRuntime(transformers: TransformersModule): void {
  const { env } = transformers;
  env.allowLocalModels = false;
  env.useBrowserCache = true;

  const wasm = env.backends.onnx.wasm;
  if (!wasm) {
    throw new Error("This @huggingface/transformers build has no WASM backend.");
  }
  // `onnx/` is copied into the extension package by the build; the runtime
  // appends `ort-wasm-simd-threaded.<variant>.mjs` next to this prefix.
  wasm.wasmPaths = extensionUrl("onnx/");
  // MV3 offscreen pages have no COOP/COEP, so SharedArrayBuffer (threads) is
  // unavailable and every threaded path fails.
  wasm.numThreads = 1;
  // Run inference on this page instead of a proxy worker, which would need its
  // own module resolution for the WASM assets.
  wasm.proxy = false;
}

function readProgressEvent(event: unknown): void {
  if (typeof event !== "object" || event === null) {
    return;
  }
  const record = event as Record<string, unknown>;
  const status = typeof record.status === "string" ? record.status : "";
  if (status === "progress" || status === "download") {
    const percent =
      typeof record.progress === "number" && Number.isFinite(record.progress)
        ? Math.max(0, Math.min(100, record.progress))
        : undefined;
    publish({
      status: "downloading",
      stage: "download",
      percent,
      loaded: typeof record.loaded === "number" ? record.loaded : undefined,
      total: typeof record.total === "number" ? record.total : undefined,
      file: typeof record.file === "string" ? record.file : undefined,
      message: undefined,
    });
    return;
  }
  if (status === "done" || status === "ready") {
    publish({ status: "loading", stage: "load", percent: undefined });
  }
}

async function createGenerator(
  transformers: TransformersModule,
  modelId: string,
  device: LocalModelDevice,
): Promise<LoadedGenerator> {
  // `pipelineOptions` is the single source of truth: an explicit q8 on both
  // WASM and WebGPU, and an assertion that refuses q4/q4f16/fp32/auto.
  // Omitting `dtype` here would silently load multi-GB fp32 weights and abort
  // with `std::bad_alloc`; q4 overflows to NaN logits on the 0.5B model.
  const { device: resolvedDevice, dtype } = pipelineOptions(device);
  const generator = (await transformers.pipeline("text-generation", modelId, {
    device: resolvedDevice,
    dtype,
    progress_callback: readProgressEvent,
  })) as unknown as TextGenerator;
  return {
    generator,
    device: resolvedDevice,
    dtype,
    modelId,
    dispose: typeof generator.dispose === "function" ? () => generator.dispose?.() : undefined,
  };
}

/**
 * Load the pipeline, trying WASM first and falling back to a single WebGPU
 * attempt when an adapter exists. `forcedDevice` is used for the retry after
 * an execution failure so the session sticks to the device that works.
 *
 * A live pipeline for the same model is reused, so repeated test clicks and
 * rewrites never allocate a second copy of the weights.
 */
async function loadGenerator(
  modelId: string,
  forcedDevice?: LocalModelDevice,
): Promise<LoadedGenerator> {
  const current = slot.loaded;
  if (current && current.modelId === modelId && (!forcedDevice || current.device === forcedDevice)) {
    return current;
  }
  if (!forcedDevice && slot.loadingPromise && slot.loadingModelId === modelId) {
    return slot.loadingPromise;
  }

  const promise = (async () => {
    publish({ status: "loading", stage: "load", percent: 0, message: undefined });
    const transformers: TransformersModule = await import("@huggingface/transformers");
    configureOnnxRuntime(transformers);

    const preferred = forcedDevice ?? sessionDevice;
    const webgpuAvailable = await hasWebGpu();
    const order: LocalModelDevice[] = preferred
      ? [preferred, ...deviceOrder(webgpuAvailable).filter((device) => device !== preferred)]
      : deviceOrder(webgpuAvailable);
    const devices: LocalModelDevice[] = forcedDevice ? [forcedDevice] : order;

    const failures: string[] = [];
    for (const device of devices) {
      const dtype = dtypeForDevice(device);
      try {
        publish({ status: "loading", stage: "load", percent: 0, device, dtype });
        // Never build a second backend while the previous one is still
        // resident; this includes the failed attempt from the last iteration.
        // The in-flight promise stays so concurrent callers still share this
        // single load instead of starting a competing one.
        await releasePipeline(slot, { keepLoadingState: true });
        const entry = await createGenerator(transformers, modelId, device);
        slot.loaded = entry;
        sessionDevice = device;
        lastError = undefined;
        publish({
          status: "ready",
          stage: "ready",
          percent: 100,
          device,
          dtype,
          message: undefined,
        });
        return entry;
      } catch (error) {
        // A partial pipeline may have allocated an EP before throwing; drop
        // every reference before the next device is attempted.
        await releasePipeline(slot, { keepLoadingState: true });
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${device} (${dtype}): ${message}`);
        const next = fallbackDevice(device);
        publish({
          status: "loading",
          stage: "load",
          percent: 0,
          device: next ?? device,
          dtype: next ? dtypeForDevice(next) : dtype,
          message: `${device} failed, trying the next backend: ${message}`,
        });
      }
    }

    const summary = failures.join(" | ");
    throw new Error(
      summary
        ? `Could not initialize the local ONNX model. ${summary}`
        : "Could not initialize the local ONNX model.",
    );
  })();

  slot.loadingModelId = modelId;
  slot.loadingPromise = promise;

  try {
    return await promise;
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    publish({ status: "error", stage: "error", message: lastError });
    throw error;
  } finally {
    // Only clear the slot if it still points at this load; a concurrent cache
    // clear may already have replaced or dropped it.
    if (slot.loadingPromise === promise) {
      slot.loadingPromise = null;
    }
    if (slot.loadingModelId === modelId) {
      slot.loadingModelId = null;
    }
  }
}

/** Run one chat generation, retrying once on WebGPU when WASM throws. */
async function runGeneration(
  modelId: string,
  system: string,
  user: string,
): Promise<{ text: string; device: LocalModelDevice; dtype: LocalModelDtype }> {
  let entry = await loadGenerator(modelId);
  publish({
    status: "loading",
    stage: "generate",
    percent: undefined,
    device: entry.device,
    dtype: entry.dtype,
  });

  const run = (target: LoadedGenerator) =>
    target.generator(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      GENERATION_OPTIONS,
    );

  let output: unknown;
  try {
    output = await run(entry);
  } catch (error) {
    const fallback = fallbackDevice(entry.device, await hasWebGpu());
    if (!fallback) {
      throw error;
    }
    publish({
      status: "loading",
      stage: "load",
      device: fallback,
      dtype: dtypeForDevice(fallback),
      message: `${entry.device} generation failed, retrying on ${fallback}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    });
    // Release the failed pipeline (its execution provider, buffers and cached
    // promise) before the fallback pipeline allocates anything. Without this,
    // both copies of the weights are resident at the same time.
    await releasePipeline(slot);
    entry = await loadGenerator(modelId, fallback);
    publish({
      status: "loading",
      stage: "generate",
      percent: undefined,
      device: entry.device,
      dtype: entry.dtype,
    });
    output = await run(entry);
  }

  publish({
    status: "ready",
    stage: "ready",
    percent: 100,
    device: entry.device,
    dtype: entry.dtype,
    message: undefined,
  });
  return { text: extractText(output), device: entry.device, dtype: entry.dtype };
}

async function isModelCached(modelId: string): Promise<boolean> {
  if (slot.loaded && slot.loaded.modelId === modelId) {
    return true;
  }
  try {
    if (typeof caches === "undefined") {
      return false;
    }
    // `caches.open` creates a missing cache; never turn a status check into a
    // write, especially right after the user cleared the cache.
    if (!(await caches.has(CACHE_NAME))) {
      return false;
    }
    const cache = await caches.open(CACHE_NAME);
    const requests = await cache.keys();
    return requests.some((request) => request.url.includes(modelId));
  } catch {
    return false;
  }
}

async function status(modelId: string): Promise<LocalModelStatus> {
  const downloaded = await isModelCached(modelId);
  const device = slot.loaded?.device ?? sessionDevice ?? undefined;
  return {
    supported: true,
    downloaded,
    modelId,
    device,
    dtype: slot.loaded?.dtype ?? (device ? dtypeForDevice(device) : undefined),
    message: lastError,
    progress: { ...progress },
  };
}

/**
 * Drop the live pipeline, the device memo, progress and every transformers
 * cache. Settings live in chrome.storage and are untouched, so the card keeps
 * working without a reload and only the weights have to be downloaded again.
 */
async function clearModelCache(): Promise<LocalModelCacheClearResult> {
  // Release the execution provider first: deleting the Cache API entries does
  // not free the buffers of a pipeline that is still loaded.
  await releasePipeline(slot);
  sessionDevice = null;
  lastError = undefined;
  progress = { status: "idle", stage: "idle" };

  const deleted: string[] = [];
  const failed: string[] = [];

  if (typeof caches === "undefined") {
    failed.push("The Cache API is unavailable in this browser.");
  } else {
    let names: string[] = transformersCacheNames([]);
    try {
      names = transformersCacheNames(await caches.keys());
    } catch (error) {
      failed.push(
        `Could not list caches: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    // Deleting the whole `transformers-cache` (and any variant name) removes
    // the q8 weights together with every legacy q4/q4f16 artifact from older
    // builds, so a stale half-precision export can never be reused.
    for (const name of names) {
      try {
        if (await caches.delete(name)) {
          deleted.push(name);
        }
      } catch (error) {
        failed.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  publish({ status: "idle", stage: "idle", percent: undefined, device: undefined, message: undefined });
  return { deleted, failed };
}

function extractText(output: unknown): string {
  const first = Array.isArray(output) ? output[0] : output;
  if (typeof first === "string") {
    return first;
  }
  if (typeof first !== "object" || first === null) {
    return "";
  }
  const generated = (first as { generated_text?: unknown }).generated_text;
  if (typeof generated === "string") {
    return generated;
  }
  if (Array.isArray(generated)) {
    const assistant = [...generated]
      .reverse()
      .find(
        (message) =>
          typeof message === "object" &&
          message !== null &&
          (message as { role?: unknown }).role === "assistant",
      ) as { content?: unknown } | undefined;
    if (assistant && typeof assistant.content === "string") {
      return assistant.content;
    }
    const last = generated[generated.length - 1];
    if (typeof last === "string") {
      return last;
    }
    if (typeof last === "object" && last !== null) {
      const content = (last as { content?: unknown }).content;
      if (typeof content === "string") {
        return content;
      }
    }
  }
  return "";
}

interface OffscreenMessage {
  target?: unknown;
  type?: unknown;
  modelId?: unknown;
  system?: unknown;
  user?: unknown;
}

async function handle(message: OffscreenMessage): Promise<
  { ok: true; data: unknown } | { ok: false; error: OffscreenError }
> {
  const modelId =
    typeof message.modelId === "string" && message.modelId.trim()
      ? message.modelId.trim()
      : DEFAULT_MODEL_ID;

  try {
    switch (message.type) {
      case "local-model:status":
        return { ok: true, data: await status(modelId) };

      case "local-model:download": {
        await loadGenerator(modelId);
        return { ok: true, data: await status(modelId) };
      }

      case "local-model:test": {
        // Prove an actual generation, not just that the weights are cached.
        // A live pipeline (and a live load promise) is reused, so repeated
        // clicks do not allocate the model again. A garbled answer is reported
        // as a typed error, never shown as a successful test.
        const started = performance.now();
        const cachedBefore = await isModelCached(modelId);
        const { text, device, dtype } = await runGeneration(
          modelId,
          "You are a concise assistant.",
          TEST_PROMPT,
        );
        if (isGarbledOutput(text)) {
          throw garbledError();
        }
        const result: LocalModelTestResult = {
          text,
          device,
          dtype,
          elapsedMs: Math.round(performance.now() - started),
          cachedBefore,
          modelId,
        };
        lastError = undefined;
        return { ok: true, data: result };
      }

      case "local-model:clear-cache":
        return { ok: true, data: await clearModelCache() };

      case "local-model:generate": {
        const system = typeof message.system === "string" ? message.system : "";
        const user = typeof message.user === "string" ? message.user : "";
        if (!user.trim()) {
          return { ok: false, error: { message: "The local model received an empty prompt." } };
        }
        const { text, device } = await runGeneration(modelId, system, user);
        if (isGarbledOutput(text)) {
          throw garbledError();
        }
        return { ok: true, data: { text, device } };
      }

      default:
        return { ok: false, error: { message: "Unknown offscreen request." } };
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    publish({ status: "error", stage: "error", message: lastError });
    return {
      ok: false,
      error: { code: errorCode(error), message: lastError },
    };
  }
}

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (typeof message !== "object" || message === null) {
    return false;
  }
  const candidate = message as OffscreenMessage;
  if (candidate.target !== OFFSCREEN_TARGET) {
    return false;
  }

  void handle(candidate)
    .then(sendResponse)
    .catch((error: unknown) => {
      sendResponse({
        ok: false,
        error: {
          code: errorCode(error),
          message: error instanceof Error ? error.message : String(error),
        },
      });
    });
  return true;
});
