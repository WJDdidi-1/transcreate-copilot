import type { BrowserAiAvailability, WebAiTargetId } from "@transcreate/core";

export type DirectEngineId = "browser-ai" | "ollama" | "custom";
export type EngineId = DirectEngineId | "bridge";

/** Everything the content script needs to copy or open a zero-key super prompt. */
export interface BridgePayload {
  prompt: string;
  url: string;
  targetId: WebAiTargetId;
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
  /** Human-readable last fallback reason. */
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
