import type {
  ConnectionTestResult,
  LlmErrorKind,
  OllamaModel,
  RewriteInput,
  RewriteResponse,
  TranscreateInput,
  TranscreateResponse,
  VibeCheckInput,
  VibeCheckResponse,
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
import type { ExtensionSettings, PublicSettings } from "./settings";

/** Explicit config for testing one saved profile without saving it first. */
export interface LlmTestConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface BackgroundError {
  kind: LlmErrorKind | "unsupported" | "unknown" | "garbled";
  message: string;
  status?: number;
  details?: string;
  retryable?: boolean;
}

export type BackgroundResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: BackgroundError };

export interface OllamaModelsData {
  baseUrl: string;
  models: OllamaModel[];
}

export type BackgroundRequest =
  | { type: "settings:get" }
  | { type: "settings:public" }
  | { type: "settings:save"; settings: Partial<ExtensionSettings> }
  | { type: "llm:test"; config?: LlmTestConfig }
  | { type: "llm:transcreate"; input: TranscreateInput }
  | { type: "llm:vibe"; input: VibeCheckInput }
  | { type: "llm:rewrite"; input: RewriteInput }
  | { type: "rewrite:inline"; input: RewriteInput }
  | { type: "ollama:models"; baseUrl?: string }
  | { type: "engines:status" }
  | { type: "browserai:download" }
  | { type: "browserai:download-status" }
  | { type: "localmodel:status" }
  | { type: "localmodel:download" }
  | { type: "localmodel:test" }
  | { type: "localmodel:clear-cache" }
  | { type: "ui:open-settings" };

export interface BackgroundDataMap {
  "settings:get": ExtensionSettings;
  "settings:public": PublicSettings;
  "settings:save": ExtensionSettings;
  "llm:test": ConnectionTestResult;
  "llm:transcreate": GenerateOutcome<TranscreateResponse>;
  "llm:vibe": GenerateOutcome<VibeCheckResponse>;
  "llm:rewrite": GenerateOutcome<RewriteResponse>;
  "rewrite:inline": GenerateOutcome<RewriteResponse>;
  "ollama:models": OllamaModelsData;
  "engines:status": EngineStatus;
  "browserai:download": BrowserAiDownloadState;
  "browserai:download-status": BrowserAiDownloadState;
  "localmodel:status": LocalModelStatus;
  "localmodel:download": LocalModelStatus;
  "localmodel:test": LocalModelTestResult;
  "localmodel:clear-cache": LocalModelCacheClearResult;
  "ui:open-settings": null;
}

export type BackgroundMessage =
  | { type: "transcreate:toggle-drawer" }
  | { type: "transcreate:open-drawer" };

/** Background → content progress for the first local-model download. */
export interface InlineProgressMessage {
  type: "inline:progress";
  progress: LocalModelProgress;
}

function unknownError(message: string): BackgroundResponse<never> {
  return {
    ok: false,
    error: { kind: "unknown", message },
  };
}

/** Typed wrapper around runtime messaging with a readable fallback. */
export async function sendBackground<K extends keyof BackgroundDataMap>(
  request: Extract<BackgroundRequest, { type: K }>,
): Promise<BackgroundResponse<BackgroundDataMap[K]>> {
  try {
    const response = (await browser.runtime.sendMessage(request)) as
      | BackgroundResponse<BackgroundDataMap[K]>
      | undefined;

    if (!response) {
      return unknownError(
        "The extension background worker did not respond. Reload the extension and try again.",
      );
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return unknownError(
      `Could not reach the extension background worker: ${message}. Reload the extension and try again.`,
    );
  }
}

export function describeError(error: BackgroundError): string {
  const status = error.status !== undefined ? ` (HTTP ${error.status})` : "";
  return `${error.message}${status}`;
}
