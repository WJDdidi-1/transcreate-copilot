import { listOllamaModels, testConnection } from "@transcreate/core";
import { browser } from "wxt/browser";
import {
  buildTranscreateBridge,
  buildVibeBridge,
  generateTranscreate,
  generateVibeCheck,
  getBrowserAiDownloadState,
  getEngineStatus,
  startBrowserAiDownload,
} from "../lib/engines";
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

/** Ordered browser language preferences used to resolve the `auto` UI locale. */
function systemTags(): string[] {
  try {
    return typeof navigator !== "undefined" && Array.isArray(navigator.languages)
      ? navigator.languages
      : [];
  } catch {
    return [];
  }
}

/** Browser/OS language used to resolve the `auto` preferences. */
function systemTag(): string {
  try {
    const tag = browser.i18n?.getUILanguage?.();
    if (tag) {
      return tag;
    }
  } catch {
    // Fall through to navigator.
  }
  return typeof navigator !== "undefined" && navigator.language ? navigator.language : "en";
}

async function handleRequest(request: BackgroundRequest): Promise<BackgroundResponse<unknown>> {
  switch (request.type) {
    case "settings:get":
      return { ok: true, data: await loadSettings() };

    case "settings:public":
      return {
        ok: true,
        data: toPublicSettings(await loadSettings(), systemTag(), systemTags()),
      };

    case "settings:save":
      return { ok: true, data: await saveSettings(normalizeSettings(request.settings)) };

    case "llm:test": {
      const settings = await loadSettings();
      const config = request.config ?? toLlmConfig(settings);
      return testConnection(config);
    }

    case "llm:transcreate": {
      const settings = await loadSettings();
      return { ok: true, data: await generateTranscreate(settings, request.input) };
    }

    case "llm:vibe": {
      const settings = await loadSettings();
      return { ok: true, data: await generateVibeCheck(settings, request.input) };
    }

    case "bridge:transcreate": {
      const settings = await loadSettings();
      return { ok: true, data: buildTranscreateBridge(settings, request.input) };
    }

    case "bridge:vibe": {
      const settings = await loadSettings();
      return { ok: true, data: buildVibeBridge(settings, request.input) };
    }

    case "ollama:models": {
      const settings = await loadSettings();
      const listed = await listOllamaModels({
        baseUrl: request.baseUrl || settings.ollamaBaseUrl,
      });
      if (!listed.ok) {
        return { ok: false, error: listed.error };
      }
      return { ok: true, data: listed.data };
    }

    case "engines:status": {
      const settings = await loadSettings();
      return { ok: true, data: await getEngineStatus(settings) };
    }

    case "browserai:download":
      return { ok: true, data: startBrowserAiDownload() };

    case "browserai:download-status":
      return { ok: true, data: getBrowserAiDownloadState() };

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
        // `auto` resolves to browser.i18n.getUILanguage() for both the UI and
        // the native language, so first-run settings adapt to the host.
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
