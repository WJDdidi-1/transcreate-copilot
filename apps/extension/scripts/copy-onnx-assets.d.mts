/** Types for the plain-Node ONNX runtime copy script used by wxt.config.ts. */
export const ONNX_RUNTIME_VARIANTS: string[];
export const REQUIRED_ONNX_RUNTIME_FILES: string[];
export function onnxRuntimeFiles(variants?: string[]): string[];
export function missingOnnxRuntimeFiles(names: string[]): string[];
export function findOnnxDist(): string | undefined;
export function copyOnnxRuntime(): void;
