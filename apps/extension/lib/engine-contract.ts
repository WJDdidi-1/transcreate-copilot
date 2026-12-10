import type { BrowserAiAvailability } from "@transcreate/core";
import type { EngineFailureCode, SilentEngineId } from "./engine-router";
import type { LocalModelDevice, LocalModelDtype } from "./local-model";

export type DirectEngineId = SilentEngineId;
export type EngineId = SilentEngineId;

export interface EngineResult<T> {
  kind: "result";
  engine: DirectEngineId;
  data: T;
  /** Why earlier engines were skipped, for transparent UI copy. */
  notes: string[];
}

/**
 * The silent pipeline never falls back to a browser tab. When every engine
 * fails, the caller gets readable notes and shows an actionable error.
 */
export interface EngineFailure {
  kind: "error";
  reason: string;
  notes: string[];
  /** `garbled` marks unusable local output, so the UI can show a recovery hint. */
  code?: EngineFailureCode;
}

export type GenerateOutcome<T> = EngineResult<T> | EngineFailure;

export type LocalModelProgressStatus = "idle" | "loading" | "downloading" | "ready" | "error";

/** Progress streamed from the offscreen document to the in-page bar. */
export interface LocalModelProgress {
  status: LocalModelProgressStatus;
  /** Machine-readable stage: `load`, `download`, `generate`, `ready`. */
  stage: string;
  /** 0–100, from the transformers.js progress callback. */
  percent?: number;
  loaded?: number;
  total?: number;
  file?: string;
  message?: string;
  /** Device the runtime picked for the active load or generation. */
  device?: LocalModelDevice;
  /** Forced q8 dtype passed to `pipeline()` for that device. */
  dtype?: LocalModelDtype;
}

export interface LocalModelStatus {
  supported: boolean;
  downloaded: boolean;
  modelId: string;
  device?: LocalModelDevice;
  /** Forced q8 dtype for `device`; shown as `WASM · q8`. */
  dtype?: LocalModelDtype;
  message?: string;
  progress?: LocalModelProgress;
}

/**
 * Result of the explicit "Test local inference" action: a real short
 * generation through the offscreen pipeline, unlike `downloaded`, which only
 * proves the weights are cached.
 */
export interface LocalModelTestResult {
  text: string;
  device: LocalModelDevice;
  /** Forced q8 dtype used by the pipeline that produced this result. */
  dtype: LocalModelDtype;
  elapsedMs: number;
  /** Whether weights were already cached before this run started. */
  cachedBefore: boolean;
  modelId: string;
}

/** What `caches.delete()` actually removed during a cache clear. */
export interface LocalModelCacheClearResult {
  deleted: string[];
  failed: string[];
}

export interface EngineStatus {
  browserAi: BrowserAiAvailability;
  browserAiMessage: string;
  ollamaReachable: boolean;
  ollamaModels: string[];
  ollamaHint?: string;
  customConfigured: boolean;
  customModel: string;
  localModel: LocalModelStatus;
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
