import type { PlatformUsage, QuotaSnapshot, RouteModel, TaskTier, UsageWindow } from "./types.js";

/**
 * Thresholds are inclusive/exclusive exactly as the owner's quota policy states:
 * - OpenCode Go degrades above 80% of 5h or above 85% of 30d.
 * - Antigravity Pro is skipped at or above 70% of 5h or weekly.
 * - Gemini 4 Hydrogen (Antigravity Chat) and the Argon fallback guard at or above 70%.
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
     * Drafting guard for the fallback Gemini (`opencode-go/gemini-4-argon`)
     * and for the primary Antigravity Gemini (`gemini-4-hydrogen`). Both use the
     * same 70% protection as Antigravity Pro: at or above 70% on 5h or weekly,
     * the route moves to the next entry in the fallback chain.
     */
    draftingGuardAtOrAbove: 70,
    exhaustedAtOrAbove: 100,
  },
  antigravityGemini: {
    /** Gemini 4 Hydrogen lives in the Antigravity Chat tab; same 70% guard. */
    draftingGuardAtOrAbove: 70,
    exhaustedAtOrAbove: 100,
  },
  /** A snapshot older than this is treated as stale. */
  stalenessMs: 24 * 60 * 60 * 1000,
} as const;

/**
 * Primary drafting model. Orca's Antigravity Chat tab exposes Gemini 4 Hydrogen
 * as `model=gemini-4-hydrogen` (confirmed by `orca orchestration worker-start
 * --agent antigravity`). It is not an OpenCode model: the OpenCode provider
 * only lists `gemini-4-argon`, which is why the model list looked misleading.
 */
export const ANTIGRAVITY_DRAFTING_MODEL = {
  platform: "antigravity",
  provider: "antigravity",
  modelId: "gemini-4-hydrogen",
  model: "antigravity/gemini-4-hydrogen",
  alias: "Gemini 4 Hydrogen",
  pool: "antigravity-gemini",
} as const;

/**
 * Fallback drafting model: the only Gemini inside OpenCode. Used only when the
 * Antigravity Gemini pool is at or above the 70% guard.
 */
export const SESSION_DRAFTING_MODEL = {
  provider: "opencode-go",
  modelId: "gemini-4-argon",
  model: "opencode-go/gemini-4-argon",
  alias: "Gemini 4 Argon, session fallback",
  pool: "opencode-go",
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
 * - antigravity-gemini: 50% used everywhere (drafting has headroom).
 * - gemini (Argon fallback): 50% used everywhere.
 */
export const SAFE_DEFAULT_USAGE: PlatformUsage = {
  "opencode-go": { h5: 50, weekly: 50, d30: 50 },
  "antigravity-pro": { h5: 70, weekly: 70, d30: 50 },
  "zcode-max": { h5: 60, weekly: 75, d30: 50 },
  /** Hydrogen drafting stays available at the default: both windows are < 70%. */
  "antigravity-gemini": { h5: 50, weekly: 50, d30: 50 },
  /** Argon fallback also stays available at the default. */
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
      "antigravity-gemini": {
        ...(SAFE_DEFAULT_USAGE["antigravity-gemini"] ?? { h5: 50, weekly: 50, d30: 50 }),
      },
      gemini: { ...(SAFE_DEFAULT_USAGE.gemini ?? { h5: 50, weekly: 50, d30: 50 }) },
    },
  };
}

/** Relative quota cost of one routed task, in percentage points. */
export const ESTIMATED_USAGE: Record<Exclude<RouteModel, "local-static-fallback">, UsageWindow> = {
  "opencode-go": { h5: 3, weekly: 1, d30: 0.5 },
  "antigravity-pro": { h5: 5, weekly: 2, d30: 1 },
  "antigravity-gemini": { h5: 2, weekly: 1, d30: 0.5 },
  "zcode-max": { h5: 4, weekly: 1.5, d30: 0.75 },
};

/** Relative cost of one drafting call, on Hydrogen or on the Argon fallback. */
export const ESTIMATED_DRAFTING_USAGE: UsageWindow = { h5: 2, weekly: 1, d30: 0.5 };

export const ZERO_USAGE: UsageWindow = { h5: 0, weekly: 0, d30: 0 };

/** Drafting policy mirrored in `.orca/routing.json` under `intents`. */
export const DRAFTING_POLICY = {
  intent: "post_drafting",
  alias: "Gemini 4 Hydrogen",
  platform: "antigravity",
  model: "antigravity/gemini-4-hydrogen",
  modelId: "gemini-4-hydrogen",
  pool: "antigravity-gemini",
  guard: {
    h5UsedAtOrAbove: 70,
    weeklyUsedAtOrAbove: 70,
  },
  /** Ordered fallback when Hydrogen is at or above its guard. */
  fallbackChain: ["opencode-go/gemini-4-argon", "local-static-fallback"],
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
