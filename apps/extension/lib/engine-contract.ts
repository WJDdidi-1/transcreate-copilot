import type { BrowserAiAvailability } from "@transcreate/core";
import type { WebAiSelectionId } from "./settings";

export type DirectEngineId = "browser-ai" | "ollama" | "custom";
export type EngineId = DirectEngineId | "bridge";

/** Everything the content script needs to copy or open a zero-key super prompt. */
export interface BridgePayload {
  prompt: string;
  url: string;
  targetId: WebAiSelectionId;
  targetLabel: string;
  /** False when the provider has no query support or the URL would be too long. */
  includedInQuery: boolean;
}

export interface EngineResult<T> {
  kind: "result";
  engine: DirectEngineId;
  data: T;
  /** Why earlier engines were skipped, for transparent UI copy. */
  notes: string[];
}

export interface EngineBridge {
  kind: "bridge";
  engine: "bridge";
  bridge: BridgePayload;
  /** Human-readable last fallback reason, localized to the UI language. */
  reason: string;
  notes: string[];
}

/** Never an error: the router always produces a result or a usable prompt. */
export type GenerateOutcome<T> = EngineResult<T> | EngineBridge;

export interface EngineStatus {
  browserAi: BrowserAiAvailability;
  browserAiMessage: string;
  ollamaReachable: boolean;
  ollamaModels: string[];
  ollamaHint?: string;
}

export type BrowserAiDownloadStatus = "idle" | "downloading" | "done" | "error";

/** Progress for the one-click Chrome on-device model download. */
export interface BrowserAiDownloadState {
  status: BrowserAiDownloadStatus;
  /** 0–1 fraction reported by the LanguageModel download monitor. */
  progress: number;
  /** Raw failure text, shown as a detail line. */
  message?: string;
}
