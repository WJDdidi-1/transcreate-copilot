import {
  buildCustomWebAiUrl,
  buildTranscreateSuperPrompt,
  buildVibeCheckSuperPrompt,
  buildWebAiUrl,
  callTranscreate,
  callVibeCheck,
  checkBrowserAiAvailability,
  customWebAiLabel,
  DEFAULT_OLLAMA_BASE_URL,
  getBrowserAiModel,
  listOllamaModels,
  resolveUiLanguage,
  transcreateWithBrowserAi,
  translate,
  vibeCheckWithBrowserAi,
  type BrowserAiSession,
  type TranscreateInput,
  type TranscreateResponse,
  type UiLanguageCode,
  type VibeCheckInput,
  type VibeCheckResponse,
} from "@transcreate/core";
import { browser } from "wxt/browser";
import type {
  BridgePayload,
  BrowserAiDownloadState,
  EngineStatus,
  GenerateOutcome,
} from "./engine-contract";
import { toLlmConfig, toOllamaLlmConfig, type ExtensionSettings } from "./settings";

const OLLAMA_TIMEOUT_MS = 90_000;
const CUSTOM_TIMEOUT_MS = 45_000;

function uiLocale(settings: ExtensionSettings): UiLanguageCode {
  let systemTag = "en";
  try {
    systemTag = browser.i18n?.getUILanguage?.() || "";
  } catch {
    systemTag = "";
  }
  let preferred: string[] = [];
  try {
    preferred = typeof navigator !== "undefined" && Array.isArray(navigator.languages)
      ? navigator.languages
      : [];
  } catch {
    preferred = [];
  }
  if (!systemTag && typeof navigator !== "undefined" && navigator.language) {
    systemTag = navigator.language;
  }
  return resolveUiLanguage(settings.uiLanguage, systemTag || "en", preferred);
}

/** Build the bridge payload, including the user's custom web-AI URL template. */
function bridgePayload(settings: ExtensionSettings, prompt: string): BridgePayload {
  if (settings.webAiTarget === "custom") {
    const built = buildCustomWebAiUrl(prompt, settings.customWebAiUrl);
    if (built.ok) {
      return {
        prompt,
        url: built.url,
        targetId: "custom",
        targetLabel: settings.customWebAiName || customWebAiLabel("", settings.customWebAiUrl),
        includedInQuery: built.includedInQuery,
      };
    }
    // An invalid custom URL must never dead-end the bridge: fall back to the
    // default provider, while still handing the full prompt to the clipboard.
    const fallback = buildWebAiUrl(prompt);
    return {
      prompt,
      url: fallback.url,
      targetId: fallback.target.id,
      targetLabel: fallback.target.label,
      includedInQuery: fallback.includedInQuery,
    };
  }

  const { target, url, includedInQuery } = buildWebAiUrl(prompt, settings.webAiTarget);
  return {
    prompt,
    url,
    targetId: target.id,
    targetLabel: target.label,
    includedInQuery,
  };
}

export function buildTranscreateBridge(
  settings: ExtensionSettings,
  input: TranscreateInput,
): BridgePayload {
  return bridgePayload(settings, buildTranscreateSuperPrompt(input).prompt);
}

export function buildVibeBridge(
  settings: ExtensionSettings,
  input: VibeCheckInput,
): BridgePayload {
  return bridgePayload(settings, buildVibeCheckSuperPrompt(input).prompt);
}

function errorText(error: { message: string }): string {
  return error.message;
}

async function resolveOllamaModel(settings: ExtensionSettings, notes: string[]): Promise<string> {
  const configured = settings.ollamaModel.trim();
  if (configured) {
    return configured;
  }

  const listed = await listOllamaModels({
    baseUrl: settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
    timeoutMs: 3_000,
  });
  if (!listed.ok) {
    notes.push(errorText(listed.error));
    return "";
  }

  const first = listed.data.models[0];
  if (!first) {
    notes.push("Ollama is running but no local models are installed. Run `ollama pull` first.");
    return "";
  }
  return first.name;
}

function fallbackReason(settings: ExtensionSettings): string {
  return translate(uiLocale(settings), "drawer.engineFallbackReason");
}

/**
 * Engine router for transcreation.
 *
 * Order: Chrome built-in AI → Ollama (when selected or already configured) →
 * custom API (when a key is saved) → zero-key super-prompt bridge. Every
 * failure is a note, never a dead end.
 */
export async function generateTranscreate(
  settings: ExtensionSettings,
  input: TranscreateInput,
): Promise<GenerateOutcome<TranscreateResponse>> {
  const notes: string[] = [];
  const locale = uiLocale(settings);

  const browserAi = getBrowserAiModel(globalThis);
  if (browserAi) {
    const attempt = await transcreateWithBrowserAi(browserAi, input);
    if (attempt.ok) {
      return { kind: "result", engine: "browser-ai", data: attempt.data, notes };
    }
    notes.push(attempt.reason);
  } else {
    notes.push(translate(locale, "engine.browserAi.detail"));
  }

  const wantsOllama =
    settings.mode === "ollama" || (settings.mode === "zero" && settings.ollamaModel.trim().length > 0);
  if (wantsOllama) {
    const model = await resolveOllamaModel(settings, notes);
    if (model) {
      const attempt = await callTranscreate(
        {
          ...toOllamaLlmConfig(settings, model),
          timeoutMs: OLLAMA_TIMEOUT_MS,
        },
        input,
      );
      if (attempt.ok) {
        return { kind: "result", engine: "ollama", data: attempt.data, notes };
      }
      notes.push(`Ollama (${model}) failed: ${errorText(attempt.error)}`);
    }
  }

  const config = toLlmConfig(settings);
  if (config.apiKey.trim()) {
    const attempt = await callTranscreate(
      { ...config, timeoutMs: CUSTOM_TIMEOUT_MS },
      input,
    );
    if (attempt.ok) {
      return { kind: "result", engine: "custom", data: attempt.data, notes };
    }
    notes.push(`Custom API failed: ${errorText(attempt.error)}`);
  } else if (settings.mode === "custom") {
    notes.push(translate(locale, "popup.profileMissing"));
  }

  const bridge = buildTranscreateBridge(settings, input);
  return {
    kind: "bridge",
    engine: "bridge",
    bridge,
    reason: fallbackReason(settings),
    notes,
  };
}

/** Engine router for the Vibe Check panel, with the same fallback order. */
export async function generateVibeCheck(
  settings: ExtensionSettings,
  input: VibeCheckInput,
): Promise<GenerateOutcome<VibeCheckResponse>> {
  const notes: string[] = [];
  const locale = uiLocale(settings);

  const browserAi = getBrowserAiModel(globalThis);
  if (browserAi) {
    const attempt = await vibeCheckWithBrowserAi(browserAi, input);
    if (attempt.ok) {
      return { kind: "result", engine: "browser-ai", data: attempt.data, notes };
    }
    notes.push(attempt.reason);
  } else {
    notes.push(translate(locale, "engine.browserAi.detail"));
  }

  const wantsOllama =
    settings.mode === "ollama" || (settings.mode === "zero" && settings.ollamaModel.trim().length > 0);
  if (wantsOllama) {
    const model = await resolveOllamaModel(settings, notes);
    if (model) {
      const attempt = await callVibeCheck(
        {
          ...toOllamaLlmConfig(settings, model),
          timeoutMs: OLLAMA_TIMEOUT_MS,
        },
        input,
      );
      if (attempt.ok) {
        return { kind: "result", engine: "ollama", data: attempt.data, notes };
      }
      notes.push(`Ollama (${model}) failed: ${errorText(attempt.error)}`);
    }
  }

  const config = toLlmConfig(settings);
  if (config.apiKey.trim()) {
    const attempt = await callVibeCheck(
      { ...config, timeoutMs: CUSTOM_TIMEOUT_MS },
      input,
    );
    if (attempt.ok) {
      return { kind: "result", engine: "custom", data: attempt.data, notes };
    }
    notes.push(`Custom API failed: ${errorText(attempt.error)}`);
  } else if (settings.mode === "custom") {
    notes.push(translate(locale, "popup.profileMissing"));
  }

  const bridge = buildVibeBridge(settings, input);
  return {
    kind: "bridge",
    engine: "bridge",
    bridge,
    reason: translate(locale, "drawer.bridgeFallbackReason"),
    notes,
  };
}

/** Status shown in settings: built-in AI availability and local Ollama reachability. */
export async function getEngineStatus(settings: ExtensionSettings): Promise<EngineStatus> {
  const browserAi = await checkBrowserAiAvailability(getBrowserAiModel(globalThis));

  const listed = await listOllamaModels({
    baseUrl: settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
    timeoutMs: 1_500,
  });

  return {
    browserAi: browserAi.availability,
    browserAiMessage: browserAi.message,
    ollamaReachable: listed.ok,
    ollamaModels: listed.ok ? listed.data.models.map((model) => model.name) : [],
    ollamaHint: listed.ok ? undefined : errorText(listed.error),
  };
}

/* -------------------------------------------------------------------------- */
/* Chrome built-in model download                                             */
/* -------------------------------------------------------------------------- */

let downloadState: BrowserAiDownloadState = { status: "idle", progress: 0 };

interface DownloadMonitor {
  addEventListener?: (type: string, listener: (event: unknown) => void) => void;
}

function readProgress(event: unknown): number | undefined {
  if (typeof event !== "object" || event === null) {
    return undefined;
  }
  const loaded = (event as { loaded?: unknown }).loaded;
  if (typeof loaded !== "number" || Number.isNaN(loaded)) {
    return undefined;
  }
  return Math.min(1, Math.max(0, loaded));
}

export function getBrowserAiDownloadState(): BrowserAiDownloadState {
  return { ...downloadState };
}

/**
 * Trigger the on-device model download through the documented
 * `LanguageModel.create({ monitor })` path. `availability: "downloadable"` means
 * the first successful `create()` call performs the download, so we create a
 * session, watch `downloadprogress`, then destroy it to release resources.
 */
export function startBrowserAiDownload(): BrowserAiDownloadState {
  if (downloadState.status === "downloading" || downloadState.status === "done") {
    return getBrowserAiDownloadState();
  }

  const api = getBrowserAiModel(globalThis);
  if (!api) {
    downloadState = {
      status: "error",
      progress: 0,
      message: "LanguageModel is not available in this browser.",
    };
    return getBrowserAiDownloadState();
  }

  downloadState = { status: "downloading", progress: 0 };

  void (async () => {
    try {
      const monitor = (candidate: unknown) => {
        const downloadMonitor = candidate as DownloadMonitor;
        downloadMonitor.addEventListener?.("downloadprogress", (event) => {
          const progress = readProgress(event);
          if (progress !== undefined) {
            downloadState = { status: "downloading", progress };
          }
        });
      };

      let session: BrowserAiSession;
      try {
        session = await api.create({ monitor });
      } catch {
        // Some Chrome builds do not accept a monitor option. The plain create
        // call still triggers (or awaits) the model download.
        session = await api.create();
      }
      try {
        await session.destroy?.();
      } catch {
        // Releasing the session is best-effort; the download already finished.
      }
      downloadState = { status: "done", progress: 1 };
    } catch (error) {
      downloadState = {
        status: "error",
        progress: 0,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  })();

  return getBrowserAiDownloadState();
}
