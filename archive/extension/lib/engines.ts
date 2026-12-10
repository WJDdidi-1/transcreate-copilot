import {
  buildCompactRewritePrompt,
  buildVibeCheckPrompts,
  callRewrite,
  callTranscreate,
  callVibeCheck,
  checkBrowserAiAvailability,
  DEFAULT_OLLAMA_BASE_URL,
  GARBLED_OUTPUT_NOTICE,
  getBrowserAiModel,
  isGarbledOutput,
  listOllamaModels,
  parseModelJson,
  rewriteWithBrowserAi,
  resolveUiLanguage,
  transcreateWithBrowserAi,
  translate,
  vibeCheckResponseSchema,
  vibeCheckWithBrowserAi,
  type BrowserAiSession,
  type RewriteInput,
  type RewriteResponse,
  type TranscreateInput,
  type TranscreateResponse,
  type UiLanguageCode,
  type VibeCheckInput,
  type VibeCheckResponse,
} from "@transcreate/core";
import { browser } from "wxt/browser";
import type {
  BrowserAiDownloadState,
  EngineStatus,
  GenerateOutcome,
  LocalModelCacheClearResult,
  LocalModelProgress,
  LocalModelStatus,
  LocalModelTestResult,
} from "./engine-contract";
import {
  routeSilently,
  type EngineAttempt,
  type SilentEngineId,
} from "./engine-router";
import { isOffscreenSupported, sendToOffscreen } from "./offscreen";
import type { BackgroundResponse } from "./messaging";
import { toLlmConfig, toOllamaLlmConfig, type ExtensionSettings } from "./settings";

const OLLAMA_TIMEOUT_MS = 60_000;
const OLLAMA_DISCOVERY_TIMEOUT_MS = 1_200;
const CUSTOM_TIMEOUT_MS = 30_000;

function uiLocale(settings: ExtensionSettings): UiLanguageCode {
  let systemTag = "en";
  try {
    systemTag = browser.i18n?.getUILanguage?.() || "";
  } catch {
    systemTag = "";
  }
  let preferred: string[] = [];
  try {
    preferred =
      typeof navigator !== "undefined" && Array.isArray(navigator.languages)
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

function errorText(error: { message: string }): string {
  return error.message;
}

/* -------------------------------------------------------------------------- */
/* Local ONNX model (offscreen document)                                      */
/* -------------------------------------------------------------------------- */

interface LocalGeneration {
  text: string;
  device?: "webgpu" | "wasm";
}

interface LocalPrompt {
  system: string;
  user: string;
}

type LocalGenerationResult =
  | { ok: true; data: LocalGeneration }
  | { ok: false; reason: string; code?: "garbled" };

let lastLocalProgress: LocalModelProgress = { status: "idle", stage: "idle" };

export function getLastLocalProgress(): LocalModelProgress {
  return { ...lastLocalProgress };
}

export function setLastLocalProgress(progress: LocalModelProgress): void {
  lastLocalProgress = { ...progress };
}

/** Typed failure for output that must never be written into a field. */
function garbledFailure(): { ok: false; reason: string; code: "garbled" } {
  return { ok: false, reason: GARBLED_OUTPUT_NOTICE, code: "garbled" };
}

/** Generate raw text with the offscreen ONNX pipeline. */
async function localGenerate(
  settings: ExtensionSettings,
  prompt: LocalPrompt,
): Promise<LocalGenerationResult> {
  const response = await sendToOffscreen<LocalGeneration>({
    type: "local-model:generate",
    modelId: settings.localModelId,
    system: prompt.system,
    user: prompt.user,
  });
  if (!response.ok) {
    if (response.error.code === "garbled") {
      return garbledFailure();
    }
    return { ok: false, reason: `Local model unavailable: ${response.error.message}` };
  }
  if (!response.data.text.trim()) {
    return { ok: false, reason: "The local model returned an empty answer." };
  }
  if (isGarbledOutput(response.data.text)) {
    return garbledFailure();
  }
  return { ok: true, data: response.data };
}

/* -------------------------------------------------------------------------- */
/* Shared engine plumbing                                                     */
/* -------------------------------------------------------------------------- */

interface RouterConfig {
  locale: UiLanguageCode;
  customAvailable: boolean;
  browserApi: ReturnType<typeof getBrowserAiModel>;
  localAvailable: boolean;
}

function baseRouterConfig(settings: ExtensionSettings, locale: UiLanguageCode): RouterConfig {
  const config = toLlmConfig(settings);
  return {
    locale,
    customAvailable: config.apiKey.trim().length > 0,
    browserApi: getBrowserAiModel(globalThis),
    localAvailable: isOffscreenSupported(),
  };
}

async function discoverOllamaModel(
  settings: ExtensionSettings,
  notes: string[],
): Promise<string | null> {
  const listed = await listOllamaModels({
    baseUrl: settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
    timeoutMs: OLLAMA_DISCOVERY_TIMEOUT_MS,
  });
  if (!listed.ok) {
    notes.push(errorText(listed.error));
    return null;
  }
  const first = listed.data.models[0];
  if (!first) {
    notes.push("Ollama is running but no local models are installed. Run `ollama pull` first.");
    return null;
  }
  return first.name;
}

/* -------------------------------------------------------------------------- */
/* In-place rewrite router (1 → 2 → 3 → 4)                                    */
/* -------------------------------------------------------------------------- */

/**
 * Silent rewrite router.
 *
 * Priority is exactly custom key → Ollama → Chrome built-in AI → offscreen
 * local model. Nothing opens a tab or a popup; a failure at one level becomes
 * a readable note and falls through to the next.
 */
export async function generateRewrite(
  settings: ExtensionSettings,
  input: RewriteInput,
): Promise<GenerateOutcome<RewriteResponse>> {
  const locale = uiLocale(settings);
  const config = baseRouterConfig(settings, locale);
  const notes: string[] = [];
  const customConfig = toLlmConfig(settings);

  const attempts: EngineAttempt<RewriteResponse>[] = [
    {
      engine: "custom",
      available: config.customAvailable,
      unavailableReason: translate(locale, "popup.profileMissing"),
      run: async () => {
        const result = await callRewrite(
          { ...customConfig, timeoutMs: CUSTOM_TIMEOUT_MS },
          input,
        );
        return result.ok
          ? { ok: true, data: result.data }
          : { ok: false, reason: `Custom API failed: ${errorText(result.error)}` };
      },
    },
    {
      engine: "ollama",
      available: true,
      run: async () => {
        const model = settings.ollamaModel.trim() || (await discoverOllamaModel(settings, notes));
        if (!model) {
          return { ok: false, reason: "Ollama was not detected on this computer." };
        }
        const result = await callRewrite(
          {
            ...toOllamaLlmConfig(settings, model),
            timeoutMs: OLLAMA_TIMEOUT_MS,
          },
          input,
        );
        return result.ok
          ? { ok: true, data: result.data }
          : { ok: false, reason: `Ollama (${model}) failed: ${errorText(result.error)}` };
      },
    },
    {
      engine: "browser-ai",
      available: config.browserApi !== undefined,
      unavailableReason: "Chrome built-in AI (LanguageModel) is not available.",
      run: async () => {
        const result = await rewriteWithBrowserAi(config.browserApi, input);
        return result.ok
          ? { ok: true, data: result.data }
          : {
              ok: false,
              reason: result.reason,
              code: result.code === "garbled" ? "garbled" : undefined,
            };
      },
    },
    {
      engine: "local-model",
      available: config.localAvailable,
      unavailableReason: "The offscreen document is not available in this browser.",
      run: async () => {
        const generated = await localGenerate(settings, buildCompactRewritePrompt(input));
        if (!generated.ok) {
          return generated;
        }
        if (isGarbledOutput(generated.data.text)) {
          return garbledFailure();
        }
        return {
          ok: true,
          data: { variants: [{ label: "Localized", text: generated.data.text.trim() }] },
        };
      },
    },
  ];

  const outcome = await routeSilently(attempts);
  if (!outcome.ok) {
    return {
      kind: "error",
      reason: translate(locale, "inline.offlineUnavailable"),
      notes: [...notes, ...outcome.notes],
      code: outcome.code,
    };
  }
  return {
    kind: "result",
    engine: outcome.engine,
    data: outcome.data,
    notes: [...notes, ...outcome.notes],
  };
}

/* -------------------------------------------------------------------------- */
/* Drawer transcreation and Vibe Check still use the same silent pipeline    */
/* -------------------------------------------------------------------------- */

export async function generateTranscreate(
  settings: ExtensionSettings,
  input: TranscreateInput,
): Promise<GenerateOutcome<TranscreateResponse>> {
  const locale = uiLocale(settings);
  const config = baseRouterConfig(settings, locale);
  const notes: string[] = [];
  const customConfig = toLlmConfig(settings);

  const attempts: EngineAttempt<TranscreateResponse>[] = [
    {
      engine: "custom",
      available: config.customAvailable,
      unavailableReason: translate(locale, "popup.profileMissing"),
      run: async () => {
        const result = await callTranscreate(
          { ...customConfig, timeoutMs: CUSTOM_TIMEOUT_MS },
          input,
        );
        return result.ok
          ? { ok: true, data: result.data }
          : { ok: false, reason: `Custom API failed: ${errorText(result.error)}` };
      },
    },
    {
      engine: "ollama",
      available: true,
      run: async () => {
        const model = settings.ollamaModel.trim() || (await discoverOllamaModel(settings, notes));
        if (!model) {
          return { ok: false, reason: "Ollama was not detected on this computer." };
        }
        const result = await callTranscreate(
          {
            ...toOllamaLlmConfig(settings, model),
            timeoutMs: OLLAMA_TIMEOUT_MS,
          },
          input,
        );
        return result.ok
          ? { ok: true, data: result.data }
          : { ok: false, reason: `Ollama (${model}) failed: ${errorText(result.error)}` };
      },
    },
    {
      engine: "browser-ai",
      available: config.browserApi !== undefined,
      unavailableReason: "Chrome built-in AI (LanguageModel) is not available.",
      run: async () => {
        const result = await transcreateWithBrowserAi(config.browserApi, input);
        return result.ok
          ? { ok: true, data: result.data }
          : {
              ok: false,
              reason: result.reason,
              code: result.code === "garbled" ? "garbled" : undefined,
            };
      },
    },
    {
      engine: "local-model",
      available: config.localAvailable,
      unavailableReason: "The offscreen document is not available in this browser.",
      run: async () => {
        const generated = await localGenerate(settings, buildCompactRewritePrompt(input));
        if (!generated.ok) {
          return generated;
        }
        if (isGarbledOutput(generated.data.text)) {
          return garbledFailure();
        }
        // A 0.5B model cannot honor the three-variant JSON contract, so the
        // drawer gets the compact prompt's single paragraph as one variant.
        return {
          ok: true,
          data: {
            variants: [
              {
                label: "On-device",
                text: generated.data.text.trim(),
                whyItWorks: `Rewritten locally for ${input.targetPlatform}.`,
              },
            ],
            culturalWarnings: [],
            detectedAiCliches: [],
          },
        };
      },
    },
  ];

  const outcome = await routeSilently(attempts);
  if (!outcome.ok) {
    return {
      kind: "error",
      reason: translate(locale, "drawer.engineFailed"),
      notes: [...notes, ...outcome.notes],
      code: outcome.code,
    };
  }
  return {
    kind: "result",
    engine: outcome.engine,
    data: outcome.data,
    notes: [...notes, ...outcome.notes],
  };
}

export async function generateVibeCheck(
  settings: ExtensionSettings,
  input: VibeCheckInput,
): Promise<GenerateOutcome<VibeCheckResponse>> {
  const locale = uiLocale(settings);
  const config = baseRouterConfig(settings, locale);
  const notes: string[] = [];
  const customConfig = toLlmConfig(settings);

  const attempts: EngineAttempt<VibeCheckResponse>[] = [
    {
      engine: "custom",
      available: config.customAvailable,
      unavailableReason: translate(locale, "popup.profileMissing"),
      run: async () => {
        const result = await callVibeCheck(
          { ...customConfig, timeoutMs: CUSTOM_TIMEOUT_MS },
          input,
        );
        return result.ok
          ? { ok: true, data: result.data }
          : { ok: false, reason: `Custom API failed: ${errorText(result.error)}` };
      },
    },
    {
      engine: "ollama",
      available: true,
      run: async () => {
        const model = settings.ollamaModel.trim() || (await discoverOllamaModel(settings, notes));
        if (!model) {
          return { ok: false, reason: "Ollama was not detected on this computer." };
        }
        const result = await callVibeCheck(
          {
            ...toOllamaLlmConfig(settings, model),
            timeoutMs: OLLAMA_TIMEOUT_MS,
          },
          input,
        );
        return result.ok
          ? { ok: true, data: result.data }
          : { ok: false, reason: `Ollama (${model}) failed: ${errorText(result.error)}` };
      },
    },
    {
      engine: "browser-ai",
      available: config.browserApi !== undefined,
      unavailableReason: "Chrome built-in AI (LanguageModel) is not available.",
      run: async () => {
        const result = await vibeCheckWithBrowserAi(config.browserApi, input);
        return result.ok
          ? { ok: true, data: result.data }
          : {
              ok: false,
              reason: result.reason,
              code: result.code === "garbled" ? "garbled" : undefined,
            };
      },
    },
    {
      engine: "local-model",
      available: config.localAvailable,
      unavailableReason: "The offscreen document is not available in this browser.",
      run: async () => {
        const generated = await localGenerate(settings, buildVibeCheckPrompts(input));
        if (!generated.ok) {
          return generated;
        }
        if (isGarbledOutput(generated.data.text)) {
          return garbledFailure();
        }
        const parsed = parseModelJson(generated.data.text, vibeCheckResponseSchema);
        return parsed.ok
          ? { ok: true, data: parsed.data }
          : {
              ok: false,
              reason: `Local model returned unusable JSON: ${parsed.error.message}`,
            };
      },
    },
  ];

  const outcome = await routeSilently(attempts);
  if (!outcome.ok) {
    return {
      kind: "error",
      reason: translate(locale, "drawer.engineFailed"),
      notes: [...notes, ...outcome.notes],
      code: outcome.code,
    };
  }
  return {
    kind: "result",
    engine: outcome.engine,
    data: outcome.data,
    notes: [...notes, ...outcome.notes],
  };
}

/* -------------------------------------------------------------------------- */
/* Status                                                                     */
/* -------------------------------------------------------------------------- */

export async function getLocalModelStatus(
  settings: ExtensionSettings,
): Promise<LocalModelStatus> {
  const response = await sendToOffscreen<LocalModelStatus>({
    type: "local-model:status",
    modelId: settings.localModelId,
  });
  if (!response.ok) {
    return {
      supported: false,
      downloaded: false,
      modelId: settings.localModelId,
      message: response.error.message,
      progress: lastLocalProgress,
    };
  }
  lastLocalProgress = response.data.progress ?? lastLocalProgress;
  return response.data;
}

export async function downloadLocalModel(
  settings: ExtensionSettings,
): Promise<LocalModelStatus> {
  const response = await sendToOffscreen<LocalModelStatus>({
    type: "local-model:download",
    modelId: settings.localModelId,
  });
  if (!response.ok) {
    return {
      supported: false,
      downloaded: false,
      modelId: settings.localModelId,
      message: response.error.message,
      progress: lastLocalProgress,
    };
  }
  lastLocalProgress = response.data.progress ?? lastLocalProgress;
  return response.data;
}

/**
 * Drop the downloaded weights and the live pipeline in the offscreen document.
 * Settings are untouched, so the card keeps working; the next download starts
 * from an empty Cache API.
 */
export async function clearLocalModelCache(): Promise<
  BackgroundResponse<LocalModelCacheClearResult>
> {
  const response = await sendToOffscreen<LocalModelCacheClearResult>({
    type: "local-model:clear-cache",
  });
  if (!response.ok) {
    return { ok: false, error: { kind: "unknown", message: response.error.message } };
  }
  lastLocalProgress = { status: "idle", stage: "idle" };
  return { ok: true, data: response.data };
}

/**
 * Run a real short generation through the offscreen pipeline. Unlike a status
 * check (which only knows whether weights are cached), this proves the WASM
 * runtime, the device backend, and the model all work.
 */
export async function testLocalModel(
  settings: ExtensionSettings,
): Promise<BackgroundResponse<LocalModelTestResult>> {
  const response = await sendToOffscreen<LocalModelTestResult>({
    type: "local-model:test",
    modelId: settings.localModelId,
  });
  if (!response.ok) {
    lastLocalProgress = { status: "error", stage: "error", message: response.error.message };
    return {
      ok: false,
      error: {
        kind: response.error.code === "garbled" ? "garbled" : "unknown",
        message: response.error.message,
      },
    };
  }
  lastLocalProgress = {
    status: "ready",
    stage: "ready",
    percent: 100,
    device: response.data.device,
    dtype: response.data.dtype,
  };
  return { ok: true, data: response.data };
}

/** Status shown in settings and the popup. */
export async function getEngineStatus(settings: ExtensionSettings): Promise<EngineStatus> {
  const browserAi = await checkBrowserAiAvailability(getBrowserAiModel(globalThis));

  const listed = await listOllamaModels({
    baseUrl: settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
    timeoutMs: 1_500,
  });

  const customConfig = toLlmConfig(settings);
  const localModel = await getLocalModelStatus(settings);

  return {
    browserAi: browserAi.availability,
    browserAiMessage: browserAi.message,
    ollamaReachable: listed.ok,
    ollamaModels: listed.ok ? listed.data.models.map((model) => model.name) : [],
    ollamaHint: listed.ok ? undefined : errorText(listed.error),
    customConfigured: customConfig.apiKey.trim().length > 0,
    customModel: customConfig.model,
    localModel,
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
