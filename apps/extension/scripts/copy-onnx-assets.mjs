import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Copy the ONNX Runtime WASM runtime into the extension's public directory.
 *
 * `@huggingface/transformers` imports `onnxruntime-web/webgpu`, whose bundle
 * dynamically imports `ort-wasm-simd-threaded.asyncify.mjs` next to the wasm
 * binary. Vite never sees those files because the runtime resolves them at
 * execution time from `env.backends.onnx.wasm.wasmPaths`. If they are missing
 * from `public/onnx/`, the offscreen page fails with:
 *
 *   no available backend found. ERR: [webgpu] TypeError: Failed to fetch
 *   dynamically imported module: chrome-extension://.../onnx/
 *   ort-wasm-simd-threaded.asyncify.mjs
 *
 * The copy runs before every `wxt build`/`wxt dev`, so a fresh CI clone and a
 * user build both ship a complete runtime. The files are generated, not
 * committed (see apps/extension/.gitignore).
 */

const here = dirname(fileURLToPath(import.meta.url));
const extensionRoot = resolve(here, "..");
const workspaceRoot = resolve(extensionRoot, "../..");
const targetDir = join(extensionRoot, "public/onnx");

/** Variants onnxruntime-web can select at runtime, in copy order. */
export const ONNX_RUNTIME_VARIANTS = ["asyncify", "jsep", ""];

/** Every runtime file this build must ship, `.mjs` and `.wasm` pairs. */
export function onnxRuntimeFiles(variants = ONNX_RUNTIME_VARIANTS) {
  return variants.flatMap((variant) => {
    const suffix = variant ? `.${variant}` : "";
    const base = `ort-wasm-simd-threaded${suffix}`;
    return [`${base}.mjs`, `${base}.wasm`];
  });
}

/**
 * The variants the installed onnxruntime-web can select at runtime. `asyncify`
 * is what the WebGPU bundle (`onnxruntime-web/webgpu`, the import used by
 * transformers.js) dynamically imports; `jsep` belongs to the extern-WASM and
 * default bundles, and the plain build is the Safari < 26 fallback. The unused
 * `jspi` build is skipped to keep the package ~17 MB smaller.
 */
export const REQUIRED_ONNX_RUNTIME_FILES = [
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
];

/** Return the required files that are absent from a directory listing. */
export function missingOnnxRuntimeFiles(names) {
  const present = new Set(names);
  return REQUIRED_ONNX_RUNTIME_FILES.filter((file) => !present.has(file));
}

/** Resolve `.../onnxruntime-web/dist` from the installed transformers package. */
export function findOnnxDist() {
  const transformersPkg = join(
    extensionRoot,
    "node_modules/@huggingface/transformers/package.json",
  );
  if (existsSync(transformersPkg)) {
    try {
      const realPkg = realpathSync(transformersPkg);
      const require = createRequire(realPkg);
      // `onnxruntime-web` does not export "./package.json"; resolve its entry
      // instead, which lives in the same dist directory as the wasm files.
      const entry = require.resolve("onnxruntime-web");
      const dist = dirname(entry);
      if (existsSync(join(dist, "ort-wasm-simd-threaded.asyncify.mjs"))) {
        return dist;
      }
    } catch {
      // Fall through to the pnpm store scan below.
    }
  }

  // Fallback for layouts where the symlinked package cannot be resolved (for
  // example a hoisted install): pick the onnxruntime-web copy in the store.
  const pnpmDir = join(workspaceRoot, "node_modules/.pnpm");
  if (!existsSync(pnpmDir)) {
    return undefined;
  }
  return readdirSync(pnpmDir)
    .filter((name) => name.startsWith("onnxruntime-web@"))
    .map((name) => join(pnpmDir, name, "node_modules/onnxruntime-web/dist"))
    .filter((dist) => existsSync(join(dist, "ort-wasm-simd-threaded.asyncify.mjs")))
    .sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs)[0];
}

function digest(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function copyOnnxRuntime() {
  const dist = findOnnxDist();
  if (!dist) {
    throw new Error(
      "could not find onnxruntime-web with its asyncify runtime. Run `pnpm install` before building the extension.",
    );
  }

  mkdirSync(targetDir, { recursive: true });

  const wanted = new Set(onnxRuntimeFiles());
  const available = readdirSync(dist).filter((name) => wanted.has(name));
  const missing = missingOnnxRuntimeFiles(available);
  if (missing.length > 0) {
    // Fail loudly: a build without the asyncify module produces the exact
    // dynamic-import error this script exists to prevent.
    throw new Error(
      `onnxruntime-web at ${dist} is missing required runtime files: ${missing.join(", ")}`,
    );
  }

  for (const stale of readdirSync(targetDir)) {
    if (/^ort-wasm-.*\.(mjs|wasm)$/.test(stale) && !wanted.has(stale)) {
      rmSync(join(targetDir, stale), { force: true });
      console.log(`TransCreate: removed stale ONNX runtime file ${stale}`);
    }
  }

  for (const file of available) {
    const source = join(dist, file);
    const target = join(targetDir, file);
    copyFileSync(source, target);
    if (digest(source) !== digest(target)) {
      throw new Error(`the ONNX runtime copy is not byte-identical: ${file}`);
    }
    console.log(
      `TransCreate: onnx/${file} (${formatBytes(statSync(target).size)})`,
    );
  }
  console.log(`TransCreate: copied the ONNX runtime from ${dist} to public/onnx`);
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (invokedDirectly) {
  try {
    copyOnnxRuntime();
  } catch (error) {
    console.error(
      `TransCreate: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  }
}
