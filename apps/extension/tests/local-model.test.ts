import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  deviceLabel,
  deviceOrder,
  fallbackDevice,
  trimModelOutput,
} from "../lib/local-model";
import {
  REQUIRED_ONNX_RUNTIME_FILES,
  findOnnxDist,
  missingOnnxRuntimeFiles,
  onnxRuntimeFiles,
} from "../scripts/copy-onnx-assets.mjs";

describe("local model device selection", () => {
  it("prefers WebGPU and falls back to WASM once", () => {
    expect(deviceOrder(true)).toEqual(["webgpu", "wasm"]);
  });

  it("uses only WASM when no WebGPU adapter exists", () => {
    expect(deviceOrder(false)).toEqual(["wasm"]);
  });

  it("falls back from WebGPU to WASM, and from WASM to nothing", () => {
    expect(fallbackDevice("webgpu")).toBe("wasm");
    expect(fallbackDevice("wasm")).toBeNull();
  });

  it("labels the devices for status copy", () => {
    expect(deviceLabel("webgpu")).toBe("WebGPU");
    expect(deviceLabel("wasm")).toBe("WASM");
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
