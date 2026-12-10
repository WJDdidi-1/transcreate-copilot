import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOCAL_MODEL_ID,
  DTYPE_BY_DEVICE,
  LOCAL_MODEL_PRESETS,
  TRANSFORMERS_CACHE_NAME,
  assertQuantizedDtype,
  deviceLabel,
  deviceOrder,
  deviceRuntimeLabel,
  dtypeForDevice,
  fallbackDevice,
  isTransformersCacheName,
  pipelineOptions,
  presetModelId,
  releasePipeline,
  transformersCacheNames,
  trimModelOutput,
  type PipelineSlot,
} from "../lib/local-model";
import {
  REQUIRED_ONNX_RUNTIME_FILES,
  findOnnxDist,
  missingOnnxRuntimeFiles,
  onnxRuntimeFiles,
} from "../scripts/copy-onnx-assets.mjs";

describe("local model device selection", () => {
  it("prefers WASM and only retries on WebGPU when an adapter exists", () => {
    expect(deviceOrder(true)).toEqual(["wasm", "webgpu"]);
    expect(deviceOrder(false)).toEqual(["wasm"]);
  });

  it("falls back from WASM to WebGPU only with an adapter, and never from WebGPU", () => {
    expect(fallbackDevice("wasm", true)).toBe("webgpu");
    expect(fallbackDevice("wasm", false)).toBeNull();
    expect(fallbackDevice("webgpu", true)).toBeNull();
  });

  it("labels the devices for status copy", () => {
    expect(deviceLabel("webgpu")).toBe("WebGPU");
    expect(deviceLabel("wasm")).toBe("WASM");
  });
});

describe("forced q8 dtype", () => {
  it("uses q8 on both WASM and WebGPU", () => {
    expect(dtypeForDevice("webgpu")).toBe("q8");
    expect(dtypeForDevice("wasm")).toBe("q8");
    expect(DTYPE_BY_DEVICE).toEqual({ webgpu: "q8", wasm: "q8" });
  });

  it("always passes an explicit q8 dtype to pipeline()", () => {
    expect(pipelineOptions("webgpu")).toEqual({ device: "webgpu", dtype: "q8" });
    expect(pipelineOptions("wasm")).toEqual({ device: "wasm", dtype: "q8" });
    for (const device of ["webgpu", "wasm"] as const) {
      const options = pipelineOptions(device);
      expect(options.dtype).toBe("q8");
      expect(Object.values(DTYPE_BY_DEVICE)).toContain(options.dtype);
    }
  });

  it("refuses q4, q4f16, fp32 and auto", () => {
    for (const bad of ["fp32", "fp16", "auto", "q4", "q4f16", "", undefined, null]) {
      expect(() => assertQuantizedDtype(bad, "test")).toThrow(/q8/);
    }
    expect(assertQuantizedDtype("q8")).toBe("q8");
  });

  it("labels the runtime with device and dtype", () => {
    expect(deviceRuntimeLabel("webgpu")).toBe("WebGPU · q8");
    expect(deviceRuntimeLabel("wasm")).toBe("WASM · q8");
    expect(deviceRuntimeLabel("wasm", "q8")).toBe("WASM · q8");
  });
});

describe("local model presets", () => {
  it("defaults to the 0.5B model", () => {
    expect(DEFAULT_LOCAL_MODEL_ID).toBe("onnx-community/Qwen2.5-0.5B-Instruct");
    expect(LOCAL_MODEL_PRESETS[0]?.modelId).toBe(DEFAULT_LOCAL_MODEL_ID);
  });

  it("maps each preset id to its Hugging Face model id", () => {
    expect(presetModelId("0.5b")).toBe("onnx-community/Qwen2.5-0.5B-Instruct");
    expect(presetModelId("1.5b")).toBe("onnx-community/Qwen2.5-1.5B-Instruct");
  });
});

describe("transformers cache clearing", () => {
  it("matches the library's default and future transformer caches", () => {
    expect(isTransformersCacheName(TRANSFORMERS_CACHE_NAME)).toBe(true);
    expect(isTransformersCacheName("Transformers-Cache-v2")).toBe(true);
    expect(isTransformersCacheName("workbox-precache-v2")).toBe(false);
  });

  it("always includes the default name and deletes only matching caches", () => {
    expect(transformersCacheNames([])).toEqual([TRANSFORMERS_CACHE_NAME]);
    expect(
      transformersCacheNames([
        TRANSFORMERS_CACHE_NAME,
        "transformers-cache-hash",
        "some-other-cache",
        "transformers-cache",
      ]),
    ).toEqual([TRANSFORMERS_CACHE_NAME, "transformers-cache-hash"]);
  });
});

describe("pipeline release before fallback", () => {
  it("disposes the entry, then drops the pipeline and cached promise", async () => {
    const dispose = vi.fn(async () => {});
    const promise = Promise.resolve({ dispose });
    const slot: PipelineSlot<{ dispose?: () => Promise<void> }> = {
      loaded: { dispose },
      loadingPromise: promise,
      loadingModelId: "onnx-community/Qwen2.5-0.5B-Instruct",
    };

    const result = await releasePipeline(slot);

    expect(result).toEqual({ released: true, disposed: true });
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(slot.loaded).toBeNull();
    expect(slot.loadingPromise).toBeNull();
    expect(slot.loadingModelId).toBeNull();
  });

  it("is a no-op when nothing is loaded", async () => {
    const slot: PipelineSlot<{ dispose?: () => void }> = {
      loaded: null,
      loadingPromise: null,
      loadingModelId: null,
    };
    expect(await releasePipeline(slot)).toEqual({ released: false, disposed: false });
  });

  it("drops the reference even when dispose() throws", async () => {
    const slot: PipelineSlot<{ dispose: () => void }> = {
      loaded: {
        dispose: () => {
          throw new Error("EP already gone");
        },
      },
      loadingPromise: null,
      loadingModelId: null,
    };

    const result = await releasePipeline(slot);

    expect(result.released).toBe(true);
    expect(result.error).toContain("EP already gone");
    expect(slot.loaded).toBeNull();
  });

  it("can keep the in-flight load shared during a device retry", async () => {
    const promise = Promise.resolve({});
    const slot: PipelineSlot<{ dispose?: () => void }> = {
      loaded: { dispose: vi.fn() },
      loadingPromise: promise,
      loadingModelId: "onnx-community/Qwen2.5-0.5B-Instruct",
    };

    await releasePipeline(slot, { keepLoadingState: true });

    expect(slot.loaded).toBeNull();
    expect(slot.loadingPromise).toBe(promise);
    expect(slot.loadingModelId).toBe("onnx-community/Qwen2.5-0.5B-Instruct");
  });
});

describe("trimModelOutput", () => {
  it("collapses whitespace and trims", () => {
    expect(trimModelOutput("  Hello\n\n  local   model.  ")).toBe("Hello local model.");
  });

  it("cuts on a word boundary when over the limit", () => {
    const text = "alpha beta gamma delta epsilon zeta eta theta iota kappa";
    const trimmed = trimModelOutput(text, 24);
    expect(trimmed.endsWith("…")).toBe(true);
    expect(trimmed.length).toBeLessThanOrEqual(25);
    expect(trimmed).not.toContain("gamm…");
  });

  it("keeps short answers untouched", () => {
    expect(trimModelOutput("Short answer.", 240)).toBe("Short answer.");
  });
});

describe("ONNX runtime asset list", () => {
  it("includes the asyncify, jsep and plain mjs/wasm pairs", () => {
    expect(onnxRuntimeFiles()).toEqual([
      "ort-wasm-simd-threaded.asyncify.mjs",
      "ort-wasm-simd-threaded.asyncify.wasm",
      "ort-wasm-simd-threaded.jsep.mjs",
      "ort-wasm-simd-threaded.jsep.wasm",
      "ort-wasm-simd-threaded.mjs",
      "ort-wasm-simd-threaded.wasm",
    ]);
  });

  it("reports every missing required runtime file", () => {
    expect(missingOnnxRuntimeFiles([])).toEqual(REQUIRED_ONNX_RUNTIME_FILES);
    expect(
      missingOnnxRuntimeFiles([
        "ort-wasm-simd-threaded.asyncify.mjs",
        "ort-wasm-simd-threaded.asyncify.wasm",
      ]),
    ).not.toContain("ort-wasm-simd-threaded.asyncify.mjs");
  });

  it("finds the installed dist with every required file present", () => {
    const dist = findOnnxDist();
    expect(dist, "onnxruntime-web dist should resolve after pnpm install").toBeTruthy();
    for (const file of REQUIRED_ONNX_RUNTIME_FILES) {
      expect(existsSync(join(dist as string, file)), file).toBe(true);
    }
  });
});
