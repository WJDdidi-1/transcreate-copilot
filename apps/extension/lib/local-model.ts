/**
 * Pure helpers for the offscreen ONNX model.
 *
 * The offscreen document has no COOP/COEP headers, so SharedArrayBuffer and
 * multi-threaded WASM are unavailable; `numThreads` stays at 1. WebGPU is
 * preferred, with a single wasm retry when the adapter or the execution fails.
 */

export type LocalModelDevice = "webgpu" | "wasm";

/** Devices to attempt in order, given whether a WebGPU adapter was found. */
export function deviceOrder(webgpuAvailable: boolean): LocalModelDevice[] {
  return webgpuAvailable ? ["webgpu", "wasm"] : ["wasm"];
}

/** The device to retry with after `failed`, or null when there is no fallback. */
export function fallbackDevice(failed: LocalModelDevice): LocalModelDevice | null {
  return failed === "webgpu" ? "wasm" : null;
}

/** Short label used in status and test messages. */
export function deviceLabel(device: LocalModelDevice): string {
  return device === "webgpu" ? "WebGPU" : "WASM";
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
