import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Copy the ONNX Runtime WASM assets into the extension's public directory.
 *
 * `@huggingface/transformers` depends on onnxruntime-web, whose `.wasm` and
 * loader `.mjs` files are not imported by Vite. The offscreen engine points
 * `env.backends.onnx.wasm.wasmPaths` at `onnx/` inside the extension package,
 * so these files must sit next to the built pages.
 */

const here = dirname(fileURLToPath(import.meta.url));
const extensionRoot = resolve(here, "..");
const workspaceRoot = resolve(extensionRoot, "../..");
const pnpmDir = join(workspaceRoot, "node_modules/.pnpm");
const targetDir = join(extensionRoot, "public/onnx");

const FILES = [
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
];

function findOnnxDist() {
  if (!existsSync(pnpmDir)) {
    return undefined;
  }
  const candidates = readdirSync(pnpmDir)
    .filter((name) => name.startsWith("onnxruntime-web@"))
    .map((name) => join(pnpmDir, name, "node_modules/onnxruntime-web/dist"))
    .filter((dist) => existsSync(dist))
    .sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs);
  return candidates[0];
}

const dist = findOnnxDist();
if (!dist) {
  console.error(
    "TransCreate: could not find onnxruntime-web. Run `pnpm install` before building the extension.",
  );
  process.exitCode = 1;
} else {
  mkdirSync(targetDir, { recursive: true });
  for (const file of FILES) {
    const source = join(dist, file);
    if (!existsSync(source)) {
      console.warn(`TransCreate: missing ONNX asset ${file}; the local model may fail to load.`);
      continue;
    }
    copyFileSync(source, join(targetDir, file));
  }
  console.log(`TransCreate: copied ONNX WASM assets from ${dist} to public/onnx`);
}
