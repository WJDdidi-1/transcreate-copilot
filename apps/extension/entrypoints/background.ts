import { listOllamaModels, testConnection } from "@transcreate/core";
import { browser } from "wxt/browser";
import {
  clearLocalModelCache,
  downloadLocalModel,
  generateRewrite,
  generateTranscreate,
  generateVibeCheck,
  getBrowserAiDownloadState,
  getEngineStatus,
  getLocalModelStatus,
  setLastLocalProgress,
  startBrowserAiDownload,
  testLocalModel,
} from "../lib/engines";
import type { LocalModelProgress } from "../lib/engine-contract";
import {
  type BackgroundMessage,
  type BackgroundRequest,
  type BackgroundResponse,
} from "../lib/messaging";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  saveSettings,
  toLlmConfig,
  toPublicSettings,
} from "../lib/settings";
import { openOptionsPage } from "../lib/navigation";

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

/** Tab that is currently waiting for an in-place rewrite, for progress events. */
let activeInlineTabId: number | null = null;

interface SenderLike {
  tab?: { id?: number };
}

function isLocalProgressMessage(message: unknown): message is {
  type: "local-model:progress";
  progress: LocalModelProgress;
} {
  if (typeof message !== "object" || message === null) {
    return false;
  }
  const candidate = message as { type?: unknown; progress?: unknown };
  return candidate.type === "local-model:progress" && typeof candidate.progress === "object";
}

async function forwardProgress(progress: LocalModelProgress): Promise<void> {
  setLastLocalProgress(progress);
  if (activeInlineTabId === null) {
    return;
  }
  try {
    await browser.tabs.sendMessage(activeInlineTabId, {
      type: "inline:progress",
      progress,
    });
  } catch {
    // The tab may have navigated away; the request itself still resolves.
  }
}

async function handleRequest(
  request: BackgroundRequest,
  sender?: SenderLike,
): Promise<BackgroundResponse<unknown>> {
  switch (request.type) {
    case "settings:get":
      return { ok: true, data: await loadSettings() };

    case "settings:public":
      return {
        ok: true,
        data: toPublicSettings(await loadSettings(), systemTag(), systemTags()),
      };

    case "settings:save":
      return { ok: true, data: await saveSettings(request.settings) };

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

    case "llm:rewrite": {
      const settings = await loadSettings();
      return { ok: true, data: await generateRewrite(settings, request.input) };
    }

    case "rewrite:inline": {
      const tabId = sender?.tab?.id;
      if (typeof tabId === "number") {
        activeInlineTabId = tabId;
      }
      try {
        const settings = await loadSettings();
        return { ok: true, data: await generateRewrite(settings, request.input) };
      } finally {
        activeInlineTabId = null;
      }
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

    case "localmodel:status": {
      const settings = await loadSettings();
      return { ok: true, data: await getLocalModelStatus(settings) };
    }

    case "localmodel:download": {
      const settings = await loadSettings();
      return { ok: true, data: await downloadLocalModel(settings) };
    }

    case "localmodel:test": {
      const settings = await loadSettings();
      return testLocalModel(settings);
    }

    case "localmodel:clear-cache":
      return clearLocalModelCache();

    case "ui:open-settings": {
      const opened = await openOptionsPage();
      return opened
        ? { ok: true, data: null }
        : {
            ok: false,
            error: {
              kind: "unknown",
              message: "Chrome could not open the extension options page.",
            },
          };
    }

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

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (typeof message !== "object" || message === null || !("type" in message)) {
      return false;
    }

    // Progress events produced by the offscreen document are broadcast to the
    // tab that is waiting for the rewrite; they are not requests.
    if (isLocalProgressMessage(message)) {
      void forwardProgress(message.progress);
      return false;
    }

    // Offscreen-targeted messages belong to the offscreen listener.
    if ((message as { target?: unknown }).target === "offscreen") {
      return false;
    }

    const request = message as BackgroundRequest;

    handleRequest(request, sender)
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
