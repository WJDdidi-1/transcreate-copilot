import { callTranscreate, callVibeCheck, testConnection } from "@transcreate/core";
import { browser } from "wxt/browser";
import {
  type BackgroundMessage,
  type BackgroundRequest,
  type BackgroundResponse,
} from "../lib/messaging";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  normalizeSettings,
  saveSettings,
  toLlmConfig,
  toPublicSettings,
} from "../lib/settings";

async function handleRequest(request: BackgroundRequest): Promise<BackgroundResponse<unknown>> {
  switch (request.type) {
    case "settings:get":
      return { ok: true, data: await loadSettings() };

    case "settings:public":
      return { ok: true, data: toPublicSettings(await loadSettings()) };

    case "settings:save":
      return { ok: true, data: await saveSettings(normalizeSettings(request.settings)) };

    case "llm:test":
      return testConnection(toLlmConfig(normalizeSettings(request.settings)));

    case "llm:transcreate": {
      const settings = await loadSettings();
      return callTranscreate(toLlmConfig(settings), request.input);
    }

    case "llm:vibe": {
      const settings = await loadSettings();
      return callVibeCheck(toLlmConfig(settings), request.input);
    }

    case "ui:open-settings":
      await browser.runtime.openOptionsPage();
      return { ok: true, data: null };

    default:
      return {
        ok: false,
        error: { kind: "unsupported", message: "Unknown extension request." },
      };
  }
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void (async () => {
      const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
      if (!stored[SETTINGS_STORAGE_KEY]) {
        await saveSettings(DEFAULT_SETTINGS);
      }
    })();
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (typeof message !== "object" || message === null || !("type" in message)) {
      return false;
    }

    const request = message as BackgroundRequest;

    handleRequest(request)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({
          ok: false,
          error: {
            kind: "unknown",
            message: error instanceof Error ? error.message : "Unexpected extension error.",
          },
        } satisfies BackgroundResponse<never>);
      });

    // Keep the message channel open for the async response.
    return true;
  });

  browser.commands.onCommand.addListener((command) => {
    if (command !== "toggle-transcreate-drawer") {
      return;
    }
    void (async () => {
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (tab?.id === undefined) {
          return;
        }
        const message: BackgroundMessage = { type: "transcreate:toggle-drawer" };
        await browser.tabs.sendMessage(tab.id, message);
      } catch {
        // The active tab may not be one of the supported sites; nothing to toggle.
      }
    })();
  });
});
