import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Vite emits onnxruntime-web's bundled asyncify WASM as a content-hashed asset
 * because the library references it with `new URL(..., import.meta.url)`. The
 * offscreen engine overrides `wasmPaths` to `onnx/` (the jsep + simd assets the
 * extension ships), so the hashed copy is never fetched in Chrome. Removing it
 * keeps the unpacked package and the store ZIP roughly half the size.
 */
const here = dirname(fileURLToPath(import.meta.url));
const assets = resolve(here, "../.output/chrome-mv3/assets");
if (!existsSync(assets)) {
  process.exit(0);
}

for (const file of readdirSync(assets)) {
  if (/^ort-wasm-.*\.wasm$/.test(file)) {
    rmSync(join(assets, file), { force: true });
    console.log(`TransCreate: pruned unused bundled ONNX asset assets/${file}`);
  }
}
