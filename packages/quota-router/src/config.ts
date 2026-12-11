import type { PlatformUsage, QuotaSnapshot, RouteModel, TaskTier, UsageWindow } from "./types.js";

/**
 * Thresholds are inclusive/exclusive exactly as the owner's quota policy states:
 * - OpenCode Go degrades above 80% of 5h or above 85% of 30d.
 * - Antigravity Pro is skipped at or above 70% of 5h or weekly.
 * - ZCode is protected at or above 75% weekly and needs >40% 5h remaining.
 */
export const THRESHOLDS = {
  opencode: {
    degradeH5Above: 80,
    degradeD30Above: 85,
  },
  antigravity: {
    skipAtOrAbove: 70,
    exhaustedAtOrAbove: 100,
  },
  zcode: {
    weeklyProtectionAtOrAbove: 75,
    /** Burst use needs more than 40% of the 5h window left, i.e. h5 < 60. */
    emergencyH5Below: 60,
    emergencyWeeklyBelow: 75,
  },
  gemini: {
    /**
     * Drafting stays on the session Gemini only while 5h and weekly are both
     * at or below 70%. The guard fires strictly above 70%, matching
     * `.orca/routing.json` (`h5UsedAbove` / `weeklyUsedAbove`).
     */
    draftingSkipAbove: 70,
    exhaustedAtOrAbove: 100,
  },
  /** A snapshot older than this is treated as stale. */
  stalenessMs: 24 * 60 * 60 * 1000,
} as const;

/**
 * The drafting route. `gemini-4-argon` is the only Gemini the session provider
 * exposes; the owner's name "Gemini Hydrogen" does not exist in this session,
 * so it is deliberately not used as an identifier.
 */
export const SESSION_DRAFTING_MODEL = {
  provider: "opencode-go",
  modelId: "gemini-4-argon",
  model: "opencode-go/gemini-4-argon",
  alias: "Gemini (session)",
} as const;

/**
 * Safe defaults used when `.orca/quota-state.json` is missing, corrupt, or stale.
 *
 * The router never assumes free quota. It assumes the main execution pool has
 * modest headroom, and that the two shared/scarce pools are already at their
 * protection thresholds:
 * - opencode-go: 50% used everywhere (usable builder).
 * - antigravity-pro: 70% 5h and 70% weekly (skip non-blocking review).
 * - zcode-max: 60% 5h / 75% weekly (weekly protection active, no burst).
 */
export const SAFE_DEFAULT_USAGE: PlatformUsage = {
  "opencode-go": { h5: 50, weekly: 50, d30: 50 },
  "antigravity-pro": { h5: 70, weekly: 70, d30: 50 },
  "zcode-max": { h5: 60, weekly: 75, d30: 50 },
  /** Drafting stays available at the default: both guard windows are <= 70%. */
  gemini: { h5: 50, weekly: 50, d30: 50 },
};

/** A fresh timestamp is impossible offline, so defaults are always reported stale. */
export function createSafeDefaultSnapshot(now: Date = new Date()): QuotaSnapshot {
  return {
    updatedAt: now.toISOString(),
    platforms: {
      "opencode-go": { ...SAFE_DEFAULT_USAGE["opencode-go"] },
      "antigravity-pro": { ...SAFE_DEFAULT_USAGE["antigravity-pro"] },
      "zcode-max": { ...SAFE_DEFAULT_USAGE["zcode-max"] },
      gemini: { ...(SAFE_DEFAULT_USAGE.gemini ?? { h5: 50, weekly: 50, d30: 50 }) },
    },
  };
}

/** Relative quota cost of one routed task, in percentage points. */
export const ESTIMATED_USAGE: Record<Exclude<RouteModel, "local-static-fallback">, UsageWindow> = {
  "opencode-go": { h5: 3, weekly: 1, d30: 0.5 },
  "antigravity-pro": { h5: 5, weekly: 2, d30: 1 },
  "zcode-max": { h5: 4, weekly: 1.5, d30: 0.75 },
};

/** Relative cost of one drafting call on the session Gemini. */
export const ESTIMATED_DRAFTING_USAGE: UsageWindow = { h5: 2, weekly: 1, d30: 0.5 };

export const ZERO_USAGE: UsageWindow = { h5: 0, weekly: 0, d30: 0 };

/** Drafting policy mirrored in `.orca/routing.json` under `intents`. */
export const DRAFTING_POLICY = {
  intent: "post_drafting",
  alias: "Gemini (session)",
  model: "opencode-go/gemini-4-argon",
  pool: "opencode-go",
  guard: {
    h5UsedAbove: 70,
    weeklyUsedAbove: 70,
  },
  fallbackChain: ["antigravity-pro", "local-static-fallback"],
  /** A draft must clear this audit score before growth-agent may publish it. */
  auditGate: { minScore: 85, requirePass: true },
} as const;

export interface TierPolicy {
  tier: TaskTier;
  label: string;
  allowedPools: readonly string[];
  defaultPool: RouteModel;
  fallback: "zcode-max" | "local-static-fallback";
  notes: string;
}

/** The machine-readable policy mirrored in `.orca/routing.json`. */
export const TIER_POLICIES: readonly TierPolicy[] = [
  {
    tier: "T1_ROUTINE",
    label: "Routine execution",
    allowedPools: ["opencode-go", "zcode-max", "local-static-fallback"],
    defaultPool: "opencode-go",
    fallback: "local-static-fallback",
    notes:
      "OpenCode Go is the builder. Degrade when 5h > 80% or 30d > 85%; ZCode is the burst backup only while weekly < 75% and 5h < 60%.",
  },
  {
    tier: "T2_CREATIVE_REVIEW",
    label: "Cross-cultural / de-AI review",
    allowedPools: ["antigravity-pro", "local-static-fallback"],
    defaultPool: "antigravity-pro",
    fallback: "local-static-fallback",
    notes:
      "Antigravity Pro only. If 5h or weekly >= 70%, skip the non-blocking LLM review and use the local static rule engine.",
  },
  {
    tier: "T3_CRITICAL_FIX",
    label: "Critical fix / security",
    allowedPools: ["opencode-go", "antigravity-pro", "zcode-max", "local-static-fallback"],
    defaultPool: "opencode-go",
    fallback: "local-static-fallback",
    notes:
      "OpenCode Go executes. Antigravity Pro is the blocking escalation after two consecutive failures on the same error, or the pre-merge security/architecture reviewer.",
  },
];
