import { browser } from "wxt/browser";
import type {
  LocalModelProgress,
  LocalModelStatus,
  LocalModelTestResult,
} from "../../lib/engine-contract";
import { deviceOrder, fallbackDevice, type LocalModelDevice } from "../../lib/local-model";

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
  modelId: string;
}

const CACHE_NAME = "transformers-cache";
const DEFAULT_MODEL_ID = "onnx-community/Qwen2.5-1.5B-Instruct";
const OFFSCREEN_TARGET = "offscreen";
const TEST_PROMPT =
  "Reply with one short, friendly sentence that confirms the local model is working.";

let loaded: LoadedGenerator | null = null;
let loadingPromise: Promise<LoadedGenerator> | null = null;
let loadingModelId: string | null = null;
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
  const generator = (await transformers.pipeline("text-generation", modelId, {
    device,
    // q4 keeps the 1.5B model around 1 GB; it works on both the WebGPU and the
    // WASM EP in onnxruntime-web 1.31.
    dtype: "q4",
    progress_callback: readProgressEvent,
  })) as unknown as TextGenerator;
  return { generator, device, modelId };
}

async function disposeGenerator(entry: LoadedGenerator | null): Promise<void> {
  if (!entry) {
    return;
  }
  try {
    await entry.generator.dispose?.();
  } catch {
    // Releasing an EP is best-effort; the next pipeline creates a new one.
  }
}

/**
 * Load the pipeline, trying WebGPU first and falling back to a single WASM
 * attempt. `forcedDevice` is used for the retry after an execution failure so
 * the session sticks to the device that actually works.
 */
async function loadGenerator(
  modelId: string,
  forcedDevice?: LocalModelDevice,
): Promise<LoadedGenerator> {
  if (loaded && loaded.modelId === modelId && (!forcedDevice || loaded.device === forcedDevice)) {
    return loaded;
  }
  if (loadingPromise && loadingModelId === modelId && !forcedDevice) {
    return loadingPromise;
  }

  loadingModelId = modelId;
  loadingPromise = (async () => {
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
      try {
        publish({ status: "loading", stage: "load", percent: 0, device });
        await disposeGenerator(loaded);
        loaded = null;
        const entry = await createGenerator(transformers, modelId, device);
        loaded = entry;
        sessionDevice = device;
        lastError = undefined;
        publish({
          status: "ready",
          stage: "ready",
          percent: 100,
          device,
          message: undefined,
        });
        return entry;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${device}: ${message}`);
        publish({
          status: "loading",
          stage: "load",
          percent: 0,
          device,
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

  try {
    return await loadingPromise;
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    publish({ status: "error", stage: "error", message: lastError });
    throw error;
  } finally {
    loadingPromise = null;
    loadingModelId = null;
  }
}

/** Run one generation, retrying once on WASM when a WebGPU run throws. */
async function runGeneration(
  modelId: string,
  system: string,
  user: string,
  maxNewTokens: number,
): Promise<{ text: string; device: LocalModelDevice }> {
  let entry = await loadGenerator(modelId);
  publish({ status: "loading", stage: "generate", percent: undefined, device: entry.device });

  const run = (target: LoadedGenerator) =>
    target.generator(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      {
        max_new_tokens: maxNewTokens,
        do_sample: true,
        temperature: 0.7,
        top_p: 0.9,
        repetition_penalty: 1.05,
      },
    );

  let output: unknown;
  try {
    output = await run(entry);
  } catch (error) {
    const fallback = fallbackDevice(entry.device);
    if (!fallback) {
      throw error;
    }
    publish({
      status: "loading",
      stage: "load",
      device: fallback,
      message: `${entry.device} generation failed, retrying on ${fallback}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    });
    await disposeGenerator(entry);
    loaded = null;
    entry = await loadGenerator(modelId, fallback);
    publish({ status: "loading", stage: "generate", percent: undefined, device: entry.device });
    output = await run(entry);
  }

  publish({
    status: "ready",
    stage: "ready",
    percent: 100,
    device: entry.device,
    message: undefined,
  });
  return { text: extractText(output), device: entry.device };
}

async function isModelCached(modelId: string): Promise<boolean> {
  if (loaded && loaded.modelId === modelId) {
    return true;
  }
  try {
    if (typeof caches === "undefined") {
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
  return {
    supported: true,
    downloaded,
    modelId,
    device: loaded?.device ?? sessionDevice ?? undefined,
    message: lastError,
    progress: { ...progress },
  };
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
  maxNewTokens?: unknown;
}

async function handle(message: OffscreenMessage): Promise<
  { ok: true; data: unknown } | { ok: false; error: { message: string } }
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
        const started = performance.now();
        const cachedBefore = await isModelCached(modelId);
        const { text, device } = await runGeneration(
          modelId,
          "You are a concise assistant.",
          TEST_PROMPT,
          24,
        );
        const result: LocalModelTestResult = {
          text,
          device,
          elapsedMs: Math.round(performance.now() - started),
          cachedBefore,
          modelId,
        };
        lastError = undefined;
        return { ok: true, data: result };
      }

      case "local-model:generate": {
        const system = typeof message.system === "string" ? message.system : "";
        const user = typeof message.user === "string" ? message.user : "";
        if (!user.trim()) {
          return { ok: false, error: { message: "The local model received an empty prompt." } };
        }
        const maxNewTokens =
          typeof message.maxNewTokens === "number" ? message.maxNewTokens : 800;
        const { text, device } = await runGeneration(modelId, system, user, maxNewTokens);
        return { ok: true, data: { text, device } };
      }

      default:
        return { ok: false, error: { message: "Unknown offscreen request." } };
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    publish({ status: "error", stage: "error", message: lastError });
    return { ok: false, error: { message: lastError } };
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
        error: { message: error instanceof Error ? error.message : String(error) },
      });
    });
  return true;
});
