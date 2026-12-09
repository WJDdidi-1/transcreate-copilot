import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

// TransCreate Copilot is BYOK. The user can point it at any OpenAI-compatible
// HTTPS endpoint (OpenAI, OpenRouter, Groq, a self-hosted gateway, ...), so the
// background worker needs host access to arbitrary HTTPS origins to perform the
// request without page-level CORS. Requests only ever go to the base URL saved
// in chrome.storage.local; content scripts are still limited to the four site
// patterns below.
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "TransCreate Copilot",
    description:
      "Transcreate your draft into natural Reddit, X, and Product Hunt writing, and decode the vibe of foreign posts.",
    permissions: ["storage", "activeTab"],
    host_permissions: ["https://*/*"],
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
