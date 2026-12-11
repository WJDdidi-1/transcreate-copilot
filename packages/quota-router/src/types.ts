import { z } from "zod";

/**
 * Pools that can consume quota. `antigravity-gemini` is the Antigravity Chat
 * tab (Gemini 4 Hydrogen); it pays for outbound drafting only. The local
 * static fallback is not a quota pool.
 */
export const quotaPlatformIdSchema = z.enum([
  "opencode-go",
  "antigravity-pro",
  "antigravity-gemini",
  "zcode-max",
]);

export type QuotaPlatformId = z.infer<typeof quotaPlatformIdSchema>;

/** Every routable decision, including the zero-cost local rule engine. */
export const routeModelSchema = z.enum([
  "opencode-go",
  "antigravity-pro",
  "antigravity-gemini",
  "zcode-max",
  "local-static-fallback",
]);

export type RouteModel = z.infer<typeof routeModelSchema>;

/**
 * Task tiers. They describe the kind of work, not the model:
 * - T1_ROUTINE: boilerplate, dependency work, unit tests, data cleanup.
 * - T2_CREATIVE_REVIEW: cross-cultural copy review and the de-AI gate.
 * - T3_CRITICAL_FIX: core architecture, hard bugs, security audit.
 */
export const taskTierSchema = z.enum(["T1_ROUTINE", "T2_CREATIVE_REVIEW", "T3_CRITICAL_FIX"]);

export type TaskTier = z.infer<typeof taskTierSchema>;

/**
 * Work intents that are routed independently of the coding tiers. Drafting is
 * not a coding task: it starts on Gemini 4 Hydrogen in the Antigravity Chat
 * tab and only degrades when that pool is at or above its quota guard.
 */
export const taskIntentSchema = z.enum(["post_drafting"]);

export type TaskIntent = z.infer<typeof taskIntentSchema>;

/** Used percentages, 0–100. Weekly is the 7-day/weekly bucket. */
export const usageWindowSchema = z.object({
  h5: z.number().min(0).max(100),
  weekly: z.number().min(0).max(100),
  d30: z.number().min(0).max(100),
});

export type UsageWindow = z.infer<typeof usageWindowSchema>;

export const platformUsageSchema = z.object({
  "opencode-go": usageWindowSchema,
  "antigravity-pro": usageWindowSchema,
  "zcode-max": usageWindowSchema,
  /**
   * Gemini 4 Hydrogen windows in the Antigravity Chat tab. This is the primary
   * drafting pool, so it carries its own h5/weekly/d30 windows and a 70% guard.
   * Optional so older snapshots without the key still validate; when absent the
   * router uses the safe defaults.
   */
  "antigravity-gemini": usageWindowSchema.optional(),
  /**
   * Gemini drafting windows for `opencode-go/gemini-4-argon`, the fallback used
   * only when the Antigravity Gemini pool is at or above its guard. Optional
   * for the same reason as above.
   */
  gemini: usageWindowSchema.optional(),
});

export type PlatformUsage = z.infer<typeof platformUsageSchema>;

export const quotaSnapshotSchema = z.object({
  updatedAt: z.string().datetime({ offset: true }),
  platforms: platformUsageSchema,
});

export type QuotaSnapshot = z.infer<typeof quotaSnapshotSchema>;

/** One append-only line in `.orca/usage-log.jsonl`. */
export interface UsageLogRecord {
  timestamp: string;
  /** Coding tiers keep their tier id; drafting records use the intent id. */
  tier: TaskTier | TaskIntent;
  /** Present only for intent-routed work such as `post_drafting`. */
  intent?: TaskIntent;
  decision: RouteModel;
  degradedFrom: QuotaPlatformId | null;
  estimates: UsageWindow;
  reason: string;
  /** Snapshot timestamp and staleness at decision time. */
  snapshotUpdatedAt: string;
  snapshotStale: boolean;
}

/** Supplemental context that changes the route without changing the tier. */
export interface RouteOptions {
  /** Consecutive failures on the same error; 2 escalates T3 to Antigravity Pro. */
  consecutiveFailures?: number;
  /**
   * Explicit review node. `copy` is the final launch-copy review (T2),
   * `security` is the blocking pre-merge security/architecture review (T3).
   */
  review?: "copy" | "security";
  /** Explicit snapshot, mainly for tests and CLIs. */
  snapshot?: QuotaSnapshot;
  /** Override `.orca/quota-state.json`; mainly for tests. */
  quotaStatePath?: string;
  /** Override `.orca/usage-log.jsonl`; mainly for tests. */
  usageLogPath?: string;
  /** Set false to evaluate without appending to the usage log. */
  appendLog?: boolean;
  /** Clock injection for deterministic tests. */
  now?: Date;
}

export interface QuotaFacts {
  snapshotUpdatedAt: string;
  stale: boolean;
  platforms: PlatformUsage;
  /** Human-readable active protection/threshold notes. */
  protections: string[];
}

export interface RouteDecision {
  tier: TaskTier;
  decision: RouteModel;
  /** Pool the tier would have used before degradation; null when no degradation occurred. */
  degradedFrom: QuotaPlatformId | null;
  reason: string;
  facts: QuotaFacts;
  estimates: UsageWindow;
  timestamp: string;
}

/**
 * Models a drafting call can use, addressed as provider/model.
 * - `antigravity/gemini-4-hydrogen` is the Antigravity Chat tab's Gemini 4
 *   Hydrogen and the default drafting target.
 * - `opencode-go/gemini-4-argon` is the only Gemini inside OpenCode and the
 *   first fallback when Antigravity Gemini quota is at or above the guard.
 * - `local-static-fallback` is the zero-cost deterministic last resort.
 */
export const draftingModelSchema = z.enum([
  "antigravity/gemini-4-hydrogen",
  "opencode-go/gemini-4-argon",
  "local-static-fallback",
]);

export type DraftingModel = z.infer<typeof draftingModelSchema>;

/** Route for `post_drafting`: Hydrogen first, Argon second, local rules last. */
export interface DraftingDecision {
  intent: TaskIntent;
  /** Exact provider/model identifier the host should call. */
  model: DraftingModel;
  /** Active model inside the provider, e.g. `gemini-4-hydrogen`. */
  modelId: string;
  /** Quota pool that pays for the call. */
  pool: RouteModel;
  /** Human label from `.orca/routing.json`, e.g. "Gemini 4 Hydrogen". */
  alias: string;
  degradedFrom: QuotaPlatformId | null;
  reason: string;
  facts: QuotaFacts;
  estimates: UsageWindow;
  timestamp: string;
}
