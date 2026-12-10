import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";
import { copyOnnxRuntime } from "./scripts/copy-onnx-assets.mjs";

// Silent, in-page generation only:
//   1. A custom OpenAI-compatible endpoint (BYOK, background fetch)
//   2. Local Ollama at http://localhost:11434 (background fetch)
//   3. Chrome built-in AI (`LanguageModel`, on-device)
//   4. An offline ONNX model in an offscreen document
//
// Nothing in the extension opens ChatGPT / Gemini / Claude / DeepSeek or any
// other tab for generation. Host permissions cover the user-supplied BYOK
// endpoint, loopback Ollama, and the one-time Hugging Face model download.
// The CSP adds `wasm-unsafe-eval` because onnxruntime-web instantiates
// WebAssembly inside the extension's own offscreen page.
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  hooks: {
    // Every `wxt dev` / `wxt build` / `wxt zip` (and a fresh CI clone) ships the
    // ONNX runtime next to the offscreen page. Missing asyncify files are the
    // "Failed to fetch dynamically imported module" failure, so this stays a
    // hard build error.
    "build:before": () => {
      copyOnnxRuntime();
    },
  },
  manifest: {
    name: "TransCreate Copilot",
    description:
      "Rewrite drafts in place as natural Reddit, X, and Product Hunt writing, and decode the vibe of foreign posts. Works with no API key.",
    icons: {
      16: "icon/16.png",
      32: "icon/32.png",
      48: "icon/48.png",
      128: "icon/128.png",
    },
    action: {
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    },
    permissions: ["storage", "activeTab", "offscreen"],
    // `entrypoints/options/index.html` declares
    // `manifest.open_in_tab = true`, which is the WXT-native way to keep
    // `browser.runtime.openOptionsPage()` on our own options.html tab instead of
    // the embedded frame inside chrome://extensions.
    host_permissions: [
      "https://*/*",
      "http://localhost/*",
      "http://127.0.0.1/*",
      "https://huggingface.co/*",
      "https://cdn-lfs.huggingface.co/*",
      "https://cdn-lfs-us-1.huggingface.co/*",
    ],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    commands: {
      "toggle-transcreate-drawer": {
        suggested_key: {
          default: "Alt+Shift+T",
          mac: "Alt+Shift+T",
        },
        description: "Toggle the TransCreate drawer",
      },
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
    optimizeDeps: {
      // The ONNX runtime is only imported by the offscreen page; pre-bundling
      // it in the dev server breaks its worker/WASM asset URLs.
      exclude: ["@huggingface/transformers", "onnxruntime-web"],
    },
    build: {
      // The transformers bundle is large; it is lazy-loaded in the offscreen
      // page and never part of the content script.
      chunkSizeWarningLimit: 4_000,
    },
  }),
});
