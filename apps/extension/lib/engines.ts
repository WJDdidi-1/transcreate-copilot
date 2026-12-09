import {
  buildTranscreateSuperPrompt,
  buildVibeCheckSuperPrompt,
  buildWebAiUrl,
  callTranscreate,
  callVibeCheck,
  checkBrowserAiAvailability,
  DEFAULT_OLLAMA_BASE_URL,
  getBrowserAiModel,
  listOllamaModels,
  transcreateWithBrowserAi,
  vibeCheckWithBrowserAi,
  type TranscreateInput,
  type TranscreateResponse,
  type VibeCheckInput,
  type VibeCheckResponse,
} from "@transcreate/core";
import type { BridgePayload, EngineStatus, GenerateOutcome } from "./engine-contract";
import {
  toLlmConfig,
  toOllamaLlmConfig,
  type ExtensionSettings,
} from "./settings";

const OLLAMA_TIMEOUT_MS = 90_000;
const CUSTOM_TIMEOUT_MS = 45_000;

function bridgePayload(settings: ExtensionSettings, prompt: string): BridgePayload {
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

  const browserAi = getBrowserAiModel(globalThis);
  if (browserAi) {
    const attempt = await transcreateWithBrowserAi(browserAi, input);
    if (attempt.ok) {
      return { kind: "result", engine: "browser-ai", data: attempt.data, notes };
    }
    notes.push(attempt.reason);
  } else {
    notes.push(
      "Chrome built-in AI is not available in this browser, so the extension used the next engine.",
    );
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

  if (settings.apiKey.trim()) {
    const attempt = await callTranscreate(
      { ...toLlmConfig(settings), timeoutMs: CUSTOM_TIMEOUT_MS },
      input,
    );
    if (attempt.ok) {
      return { kind: "result", engine: "custom", data: attempt.data, notes };
    }
    notes.push(`Custom API failed: ${errorText(attempt.error)}`);
  } else if (settings.mode === "custom") {
    notes.push("Custom API mode has no key saved, so the prompt bridge was used instead.");
  }

  const bridge = buildTranscreateBridge(settings, input);
  return {
    kind: "bridge",
    engine: "bridge",
    bridge,
    reason: notes.at(-1) ?? "No AI engine is configured yet, so this prompt is ready for a web AI.",
    notes,
  };
}

/** Engine router for the Vibe Check panel, with the same fallback order. */
export async function generateVibeCheck(
  settings: ExtensionSettings,
  input: VibeCheckInput,
): Promise<GenerateOutcome<VibeCheckResponse>> {
  const notes: string[] = [];

  const browserAi = getBrowserAiModel(globalThis);
  if (browserAi) {
    const attempt = await vibeCheckWithBrowserAi(browserAi, input);
    if (attempt.ok) {
      return { kind: "result", engine: "browser-ai", data: attempt.data, notes };
    }
    notes.push(attempt.reason);
  } else {
    notes.push(
      "Chrome built-in AI is not available in this browser, so the extension used the next engine.",
    );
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

  if (settings.apiKey.trim()) {
    const attempt = await callVibeCheck(
      { ...toLlmConfig(settings), timeoutMs: CUSTOM_TIMEOUT_MS },
      input,
    );
    if (attempt.ok) {
      return { kind: "result", engine: "custom", data: attempt.data, notes };
    }
    notes.push(`Custom API failed: ${errorText(attempt.error)}`);
  } else if (settings.mode === "custom") {
    notes.push("Custom API mode has no key saved, so the prompt bridge was used instead.");
  }

  const bridge = buildVibeBridge(settings, input);
  return {
    kind: "bridge",
    engine: "bridge",
    bridge,
    reason: notes.at(-1) ?? "No AI engine is configured yet, so this prompt is ready for a web AI.",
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
