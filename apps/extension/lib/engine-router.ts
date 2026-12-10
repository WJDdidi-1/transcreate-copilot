/**
 * Pure silent-engine routing. The background supplies one attempt per engine;
 * this module owns the fixed 1→2→3→4 order and the fall-through semantics.
 */

export type SilentEngineId = "custom" | "ollama" | "browser-ai" | "local-model";

export const SILENT_ENGINE_ORDER: readonly SilentEngineId[] = [
  "custom",
  "ollama",
  "browser-ai",
  "local-model",
];

export interface EngineAvailability {
  custom: boolean;
  ollama: boolean;
  browserAi: boolean;
  localModel: boolean;
}

export interface EngineSuccess<T> {
  ok: true;
  data: T;
}

/** Typed failure codes the router can preserve for the UI. */
export type EngineFailureCode = "garbled";

export interface EngineFailure {
  ok: false;
  reason: string;
  /** Present when the engine produced output that must never reach a field. */
  code?: EngineFailureCode;
}

export type EngineAttemptResult<T> = EngineSuccess<T> | EngineFailure;

export interface EngineAttempt<T> {
  engine: SilentEngineId;
  /** False when the engine cannot run at all (no key, no daemon, no API). */
  available: boolean;
  /** Reason to record when `available` is false. */
  unavailableReason?: string;
  run: () => Promise<EngineAttemptResult<T>>;
}

export type SilentRouteResult<T> =
  | {
      ok: true;
      engine: SilentEngineId;
      data: T;
      notes: string[];
    }
  | {
      ok: false;
      notes: string[];
      /** `garbled` when a local engine's output was rejected, not a network error. */
      code?: EngineFailureCode;
    };

/**
 * Run attempts in the fixed priority order. Unavailable engines and failures
 * add a note and fall through; the first success wins and names its engine.
 */
export async function routeSilently<T>(
  attempts: readonly EngineAttempt<T>[],
): Promise<SilentRouteResult<T>> {
  const notes: string[] = [];
  let code: EngineFailureCode | undefined;
  const byEngine = new Map(attempts.map((attempt) => [attempt.engine, attempt]));

  for (const engine of SILENT_ENGINE_ORDER) {
    const attempt = byEngine.get(engine);
    if (!attempt) {
      continue;
    }
    if (!attempt.available) {
      if (attempt.unavailableReason) {
        notes.push(attempt.unavailableReason);
      }
      continue;
    }

    let result: EngineAttemptResult<T>;
    try {
      result = await attempt.run();
    } catch (error) {
      result = {
        ok: false,
        reason: error instanceof Error ? error.message : String(error),
      };
    }

    if (result.ok) {
      return { ok: true, engine, data: result.data, notes };
    }
    if (result.code) {
      code = result.code;
    }
    notes.push(result.reason);
  }

  return code ? { ok: false, notes, code } : { ok: false, notes };
}

/** Engines that are available, in priority order. Used by settings and popup. */
export function planSilentEngines(availability: EngineAvailability): SilentEngineId[] {
  return SILENT_ENGINE_ORDER.filter((engine) => {
    switch (engine) {
      case "custom":
        return availability.custom;
      case "ollama":
        return availability.ollama;
      case "browser-ai":
        return availability.browserAi;
      case "local-model":
        return availability.localModel;
    }
  });
}
