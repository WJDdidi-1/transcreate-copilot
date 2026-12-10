import { browser } from "wxt/browser";
import type {
  LocalModelProgress,
  LocalModelStatus,
} from "../../lib/engine-contract";

/**
 * Offscreen host for the optional local ONNX model.
 *
 * Manifest V3 service workers have no DOM, WebGPU adapter, or WASM execution
 * context, so `@huggingface/transformers` runs here instead. The library is
 * imported lazily: opening settings only checks the cache, and no model code is
 * pulled in until the first rewrite or download.
 */

type TransformersModule = typeof import("@huggingface/transformers");
type TextGenerator = (
  input: unknown,
  options?: Record<string, unknown>,
) => Promise<unknown>;

interface LoadedGenerator {
  generator: TextGenerator;
  device: "webgpu" | "wasm";
}

const CACHE_NAME = "transformers-cache";
const DEFAULT_MODEL_ID = "onnx-community/Qwen2.5-1.5B-Instruct";
const OFFSCREEN_TARGET = "offscreen";

let loaded: LoadedGenerator | null = null;
let loadedModelId: string | null = null;
let loadingPromise: Promise<LoadedGenerator> | null = null;
let loadingModelId: string | null = null;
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

async function loadGenerator(modelId: string): Promise<LoadedGenerator> {
  if (loaded && loadedModelId === modelId) {
    return loaded;
  }
  if (loadingPromise && loadingModelId === modelId) {
    return loadingPromise;
  }

  loadingModelId = modelId;
  loadingPromise = (async () => {
    publish({ status: "loading", stage: "load", percent: 0, message: undefined });
    const transformers: TransformersModule = await import("@huggingface/transformers");
    const { env, pipeline } = transformers;

    // Everything ships inside the extension package; only model weights come
    // from Hugging Face, once, and are then kept in the browser cache.
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    const wasm = env.backends.onnx.wasm;
    if (wasm) {
      wasm.wasmPaths = (browser.runtime.getURL as (path: string) => string)("/onnx/");
      wasm.numThreads = 1;
    }

    const device: "webgpu" | "wasm" = (await hasWebGpu()) ? "webgpu" : "wasm";
    publish({ status: "loading", stage: "load", percent: 0, total: undefined });

    const generator = (await pipeline("text-generation", modelId, {
      device,
      dtype: "q4",
      progress_callback: readProgressEvent,
    })) as unknown as TextGenerator;

    loaded = { generator, device };
    loadedModelId = modelId;
    lastError = undefined;
    publish({ status: "ready", stage: "ready", percent: 100, message: undefined });
    return loaded;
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

async function isModelCached(modelId: string): Promise<boolean> {
  if (loaded && loadedModelId === modelId) {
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
    device: loaded?.device,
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

      case "local-model:generate": {
        const system = typeof message.system === "string" ? message.system : "";
        const user = typeof message.user === "string" ? message.user : "";
        if (!user.trim()) {
          return { ok: false, error: { message: "The local model received an empty prompt." } };
        }
        const { generator, device } = await loadGenerator(modelId);
        publish({ status: "loading", stage: "generate", percent: undefined });
        const maxNewTokens =
          typeof message.maxNewTokens === "number" ? message.maxNewTokens : 800;
        const output = await generator(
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
        const text = extractText(output);
        publish({ status: "ready", stage: "ready", percent: 100, message: undefined });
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
