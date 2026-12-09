import { z } from "zod";

/** Pools that can execute work. The local static fallback is not a quota pool. */
export const quotaPlatformIdSchema = z.enum([
  "opencode-go",
  "antigravity-pro",
  "zcode-max",
]);

export type QuotaPlatformId = z.infer<typeof quotaPlatformIdSchema>;

/** Every routable decision, including the zero-cost local rule engine. */
export const routeModelSchema = z.enum([
  "opencode-go",
  "antigravity-pro",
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
  tier: TaskTier;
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
