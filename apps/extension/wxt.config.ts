import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

// Zero-key by default, with three engine families:
//   1. Chrome built-in AI (on-device, no network, no key)
//   2. Local Ollama (`http://localhost:11434/v1`, no key)
//   3. A custom OpenAI-compatible endpoint (BYOK)
//   4. A copy/open super-prompt bridge back to a web AI (no key, no network)
//
// Host permissions are deliberately limited to the origins that can actually
// serve an engine: arbitrary HTTPS origins for user-supplied custom endpoints
// (OpenAI, OpenRouter, Groq, a self-hosted gateway, an HTTPS Ollama host) and
// plain localhost for the default Ollama daemon. Requests only ever go to the
// base URL saved in chrome.storage.local; content scripts remain limited to
// the four site patterns below.
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "TransCreate Copilot",
    description:
      "Transcreate your draft into natural Reddit, X, and Product Hunt writing, and decode the vibe of foreign posts. Works with no API key.",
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
    permissions: ["storage", "activeTab"],
    host_permissions: ["https://*/*", "http://localhost/*", "http://127.0.0.1/*"],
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
  }),
});
