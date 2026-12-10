/**
 * Pure helpers for the offscreen ONNX model.
 *
 * The offscreen document has no COOP/COEP headers, so SharedArrayBuffer and
 * multi-threaded WASM are unavailable; `numThreads` stays at 1. WASM is the
 * preferred backend: q8 weights are about 500 MB, so they fit without the
 * 4 GB `std::bad_alloc` of fp32, and they do not reproduce the q4/q4f16
 * half-precision overflow that turned the 0.5B model's logits into NaN and its
 * output into `! " # $ % 0-9`. WebGPU is only a fallback and uses q8 too.
 *
 * `dtype` is always derived here, never omitted.
 */

export type LocalModelDevice = "webgpu" | "wasm";

/** Only the quantized dtype accepted for local weights. */
export type LocalModelDtype = "q8";

/** Lighter default: 0.5B stays usable on machines where 1.5B runs out of memory. */
export const DEFAULT_LOCAL_MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

/** One-click presets shown under the model id field. */
export const LOCAL_MODEL_PRESETS = [
  { id: "0.5b", modelId: DEFAULT_LOCAL_MODEL_ID },
  { id: "1.5b", modelId: "onnx-community/Qwen2.5-1.5B-Instruct" },
] as const;

export type LocalModelPresetId = (typeof LOCAL_MODEL_PRESETS)[number]["id"];

/**
 * Quantized dtype per backend. Both use q8: WASM has no half-precision
 * activation path, and WebGPU's q4f16 export is the one that overflowed.
 */
export const DTYPE_BY_DEVICE: Readonly<Record<LocalModelDevice, LocalModelDtype>> = {
  webgpu: "q8",
  wasm: "q8",
};

/**
 * Devices to attempt in order, given whether a WebGPU adapter was found.
 * WASM/q8 is the stable default; WebGPU is only tried after it fails.
 */
export function deviceOrder(webgpuAvailable: boolean): LocalModelDevice[] {
  return webgpuAvailable ? ["wasm", "webgpu"] : ["wasm"];
}

/**
 * The device to retry with after `failed`, or null when there is no fallback.
 * WASM falls back to WebGPU only when this machine actually exposes an adapter.
 */
export function fallbackDevice(
  failed: LocalModelDevice,
  webgpuAvailable = true,
): LocalModelDevice | null {
  return failed === "wasm" && webgpuAvailable ? "webgpu" : null;
}

/** Short label used in status and test messages. */
export function deviceLabel(device: LocalModelDevice): string {
  return device === "webgpu" ? "WebGPU" : "WASM";
}

/** Quantized dtype that must be passed to `pipeline()` for this device. */
export function dtypeForDevice(device: LocalModelDevice): LocalModelDtype {
  return DTYPE_BY_DEVICE[device];
}

/**
 * Guard against a future edit silently falling back to fp32/auto or to the
 * q4 exports that produced NaN logits. `pipeline()` defaults to fp32 when
 * `dtype` is missing, which is exactly the `std::bad_alloc` failure this
 * extension had.
 */
export function assertQuantizedDtype(dtype: unknown, where = "pipeline"): LocalModelDtype {
  if (dtype !== "q8") {
    throw new Error(
      `${where} must use q8 weights because q4/q4f16 overflow to NaN and fp32 exhausts memory; refusing ${String(dtype)}.`,
    );
  }
  return dtype;
}

/**
 * Explicit pipeline options for a backend. Keeping this in one place is what
 * makes "never call pipeline without dtype" testable.
 */
export function pipelineOptions(device: LocalModelDevice): {
  device: LocalModelDevice;
  dtype: LocalModelDtype;
} {
  return {
    device,
    dtype: assertQuantizedDtype(dtypeForDevice(device), `pipeline(${device})`),
  };
}

/** `WASM · q8` / `WebGPU · q8`, used by status, progress and the test card. */
export function deviceRuntimeLabel(
  device: LocalModelDevice,
  dtype?: LocalModelDtype,
): string {
  return `${deviceLabel(device)} · ${dtype ?? dtypeForDevice(device)}`;
}

/** Resolve a preset id to its Hugging Face model id. */
export function presetModelId(id: LocalModelPresetId): string {
  const preset = LOCAL_MODEL_PRESETS.find((candidate) => candidate.id === id);
  if (!preset) {
    throw new Error(`Unknown local model preset: ${String(id)}`);
  }
  return preset.modelId;
}

export function isLocalModelPresetId(value: unknown): value is LocalModelPresetId {
  return (
    typeof value === "string" &&
    LOCAL_MODEL_PRESETS.some((preset) => preset.id === value)
  );
}

/** Cache API name used by @huggingface/transformers by default. */
export const TRANSFORMERS_CACHE_NAME = "transformers-cache";

/** True for the library's default cache and any variant it may add later. */
export function isTransformersCacheName(name: string): boolean {
  return name.toLowerCase().includes("transformers");
}

/**
 * Cache names to delete when the user asks for a clean slate. The default name
 * is always included so an explicit `caches.delete("transformers-cache")` still
 * runs even when the browser did not list it.
 */
export function transformersCacheNames(all: Iterable<string>): string[] {
  const names = new Set<string>([TRANSFORMERS_CACHE_NAME]);
  for (const name of all) {
    if (isTransformersCacheName(name)) {
      names.add(name);
    }
  }
  return [...names];
}

/** Minimal shape of a loaded pipeline that can release its execution provider. */
export interface DisposablePipeline {
  dispose?: () => Promise<void> | void;
}

/** Module-level references to the live pipeline and its in-flight promise. */
export interface PipelineSlot<T> {
  loaded: T | null;
  loadingPromise: Promise<T> | null;
  loadingModelId: string | null;
}

export interface ReleaseResult {
  /** Whether a loaded pipeline was present and dropped. */
  released: boolean;
  /** Whether its `dispose()` was actually invoked. */
  disposed: boolean;
  /** Error text when `dispose()` threw; the reference is dropped regardless. */
  error?: string;
}

/**
 * Drop every reference to a pipeline and release its execution provider.
 *
 * This runs before a WASM retry and before clearing the cache, so a failed
 * WebGPU pipeline and the new WASM pipeline never occupy memory at the same
 * time. Cleanup is best-effort: a throwing `dispose()` must not leak the
 * in-memory reference.
 *
 * `keepLoadingState` is for releasing a previous entry inside a load loop,
 * where the current in-flight promise must stay shared with concurrent callers.
 */
export async function releasePipeline<T extends DisposablePipeline>(
  slot: PipelineSlot<T>,
  options: { keepLoadingState?: boolean } = {},
): Promise<ReleaseResult> {
  const entry = slot.loaded;
  slot.loaded = null;
  if (!options.keepLoadingState) {
    slot.loadingPromise = null;
    slot.loadingModelId = null;
  }

  if (!entry) {
    return { released: false, disposed: false };
  }

  const dispose = entry.dispose;
  if (typeof dispose !== "function") {
    return { released: true, disposed: false };
  }

  try {
    await dispose.call(entry);
    return { released: true, disposed: true };
  } catch (error) {
    return {
      released: true,
      disposed: true,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Keep a model answer readable in the settings card: collapse whitespace and
 * cut at a word boundary. The full text is never needed to prove a run.
 */
export function trimModelOutput(text: string, limit = 240): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= limit) {
    return collapsed;
  }
  const clipped = collapsed.slice(0, limit);
  const lastSpace = clipped.lastIndexOf(" ");
  return `${(lastSpace > limit * 0.6 ? clipped.slice(0, lastSpace) : clipped).trimEnd()}…`;
}
