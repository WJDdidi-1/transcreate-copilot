import {
  ANTIGRAVITY_DRAFTING_MODEL,
  ESTIMATED_DRAFTING_USAGE,
  ESTIMATED_USAGE,
  SAFE_DEFAULT_USAGE,
  SESSION_DRAFTING_MODEL,
  THRESHOLDS,
  ZERO_USAGE,
} from "./config.js";
import { loadQuotaSnapshot, resolveOrcaPaths } from "./snapshot.js";
import { appendUsageRecord } from "./usage-log.js";
import type {
  DraftingDecision,
  PlatformUsage,
  QuotaFacts,
  QuotaPlatformId,
  QuotaSnapshot,
  RouteDecision,
  RouteModel,
  RouteOptions,
  TaskTier,
  UsageWindow,
} from "./types.js";

const PLATFORM_LABELS: Record<QuotaPlatformId, string> = {
  "opencode-go": "OpenCode Go",
  "antigravity-pro": "Antigravity Pro",
  "antigravity-gemini": "Gemini 4 Hydrogen (Antigravity)",
  "zcode-max": "ZCode Max",
};

function pct(value: number): string {
  return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}%`;
}

/** OpenCode Go stays the builder until 5h > 80% or 30d > 85%. */
export function isOpencodeTappedOut(usage: PlatformUsage["opencode-go"]): boolean {
  return usage.h5 > THRESHOLDS.opencode.degradeH5Above || usage.d30 > THRESHOLDS.opencode.degradeD30Above;
}

/** Antigravity is available only below 70% on both the 5h and weekly windows. */
export function isAntigravityAvailable(usage: PlatformUsage["antigravity-pro"]): boolean {
  return (
    usage.h5 < THRESHOLDS.antigravity.skipAtOrAbove &&
    usage.weekly < THRESHOLDS.antigravity.skipAtOrAbove
  );
}

export function isAntigravityExhausted(usage: PlatformUsage["antigravity-pro"]): boolean {
  const limit = THRESHOLDS.antigravity.exhaustedAtOrAbove;
  return usage.h5 >= limit || usage.weekly >= limit;
}

/** Weekly remaining must be > 25% and 5h remaining > 40% for burst use. */
export function isZcodeBurstEligible(usage: PlatformUsage["zcode-max"]): boolean {
  return (
    usage.weekly < THRESHOLDS.zcode.emergencyWeeklyBelow &&
    usage.h5 < THRESHOLDS.zcode.emergencyH5Below
  );
}

export function isZcodeWeeklyProtected(usage: PlatformUsage["zcode-max"]): boolean {
  return usage.weekly >= THRESHOLDS.zcode.weeklyProtectionAtOrAbove;
}

/**
 * Gemini 4 Hydrogen (Antigravity Chat) drafting stays available while 5h and
 * weekly are both below 70%. At or above 70% the route falls back to Argon.
 */
export function isHydrogenDraftingAvailable(usage: UsageWindow): boolean {
  return (
    usage.h5 < THRESHOLDS.antigravityGemini.draftingGuardAtOrAbove &&
    usage.weekly < THRESHOLDS.antigravityGemini.draftingGuardAtOrAbove
  );
}

/**
 * The fallback Gemini (`opencode-go/gemini-4-argon`) uses the same 70% guard on
 * its own h5/weekly windows.
 */
export function isSessionGeminiAvailable(usage: UsageWindow): boolean {
  return (
    usage.h5 < THRESHOLDS.gemini.draftingGuardAtOrAbove &&
    usage.weekly < THRESHOLDS.gemini.draftingGuardAtOrAbove
  );
}

/** Deprecated alias kept for callers that predate the Hydrogen route. */
export const isGeminiDraftingAvailable = isSessionGeminiAvailable;

/** Hydrogen drafting windows, falling back to safe defaults for old snapshots. */
export function hydrogenUsage(platforms: PlatformUsage): UsageWindow {
  return (
    platforms["antigravity-gemini"] ??
    SAFE_DEFAULT_USAGE["antigravity-gemini"] ?? { h5: 50, weekly: 50, d30: 50 }
  );
}

/** Argon drafting windows, falling back to safe defaults for old snapshots. */
export function geminiUsage(platforms: PlatformUsage): UsageWindow {
  return (
    platforms.gemini ??
    SAFE_DEFAULT_USAGE.gemini ?? { h5: 50, weekly: 50, d30: 50 }
  );
}

function protectionNotes(platforms: PlatformUsage, stale: boolean): string[] {
  const notes: string[] = [];
  const oc = platforms["opencode-go"];
  if (isOpencodeTappedOut(oc)) {
    notes.push(
      `opencode-go tapped out (5h ${pct(oc.h5)} vs >80% / 30d ${pct(oc.d30)} vs >85%)`,
    );
  }
  const ag = platforms["antigravity-pro"];
  if (!isAntigravityAvailable(ag)) {
    notes.push(
      `antigravity-pro review skipped at >=70% (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)})`,
    );
  }
  const zc = platforms["zcode-max"];
  if (isZcodeWeeklyProtected(zc)) {
    notes.push(`zcode-max weekly protection active at >=75% (weekly ${pct(zc.weekly)})`);
  }
  if (!(zc.h5 < THRESHOLDS.zcode.emergencyH5Below)) {
    notes.push(`zcode-max 5h reserve at or below 40% (5h ${pct(zc.h5)})`);
  }
  const hydrogen = hydrogenUsage(platforms);
  if (!isHydrogenDraftingAvailable(hydrogen)) {
    notes.push(
      `gemini-4-hydrogen drafting guarded at >=70% (5h ${pct(hydrogen.h5)}, weekly ${pct(hydrogen.weekly)})`,
    );
  }
  const argon = geminiUsage(platforms);
  if (!isSessionGeminiAvailable(argon)) {
    notes.push(
      `gemini-4-argon drafting fallback guarded at >=70% (5h ${pct(argon.h5)}, weekly ${pct(argon.weekly)})`,
    );
  }
  if (stale) {
    notes.push("quota snapshot missing or stale; safe defaults in force");
  }
  return notes;
}

function buildFacts(
  snapshot: QuotaSnapshot,
  stale: boolean,
  warning: string | undefined,
): QuotaFacts {
  const notes = protectionNotes(snapshot.platforms, stale);
  if (warning) {
    notes.unshift(warning);
  }
  return {
    snapshotUpdatedAt: snapshot.updatedAt,
    stale,
    platforms: snapshot.platforms,
    protections: notes,
  };
}

function reasonForZcodeIneligible(usage: PlatformUsage["zcode-max"]): string {
  const reasons: string[] = [];
  if (!(usage.weekly < THRESHOLDS.zcode.emergencyWeeklyBelow)) {
    reasons.push(`weekly used ${pct(usage.weekly)} (needs <75%, i.e. >25% left)`);
  }
  if (!(usage.h5 < THRESHOLDS.zcode.emergencyH5Below)) {
    reasons.push(`5h used ${pct(usage.h5)} (needs <60%, i.e. >40% left)`);
  }
  return reasons.join(" and ");
}

interface Choice {
  decision: RouteModel;
  degradedFrom: QuotaPlatformId | null;
  reason: string;
}

function chooseRoutine(platforms: PlatformUsage): Choice {
  const oc = platforms["opencode-go"];
  if (!isOpencodeTappedOut(oc)) {
    return {
      decision: "opencode-go",
      degradedFrom: null,
      reason: `OpenCode Go within limits (5h ${pct(oc.h5)} <= 80%, 30d ${pct(oc.d30)} <= 85%).`,
    };
  }

  const zc = platforms["zcode-max"];
  if (isZcodeBurstEligible(zc)) {
    return {
      decision: "zcode-max",
      degradedFrom: "opencode-go",
      reason: `OpenCode Go tapped out; ZCode burst backup is eligible (weekly ${pct(zc.weekly)} < 75%, 5h ${pct(zc.h5)} < 60%).`,
    };
  }

  return {
    decision: "local-static-fallback",
    degradedFrom: "opencode-go",
    reason: `OpenCode Go tapped out and ZCode is not eligible: ${reasonForZcodeIneligible(zc)}. Use the zero-cost local rule engine.`,
  };
}

function chooseCreativeReview(
  platforms: PlatformUsage,
  blocking: boolean,
): Choice {
  const ag = platforms["antigravity-pro"];
  if (blocking) {
    if (isAntigravityExhausted(ag)) {
      return {
        decision: "local-static-fallback",
        degradedFrom: "antigravity-pro",
        reason: `Antigravity Pro is exhausted (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)}); blocking review falls back to the local static rules.`,
      };
    }
    if (isAntigravityAvailable(ag)) {
      return {
        decision: "antigravity-pro",
        degradedFrom: null,
        reason: `Antigravity Pro review within budget (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)} both < 70%).`,
      };
    }
    return {
      decision: "antigravity-pro",
      degradedFrom: null,
      reason: `Blocking review: Antigravity Pro is above 70% (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)}), but the 70% skip applies only to non-blocking review.`,
    };
  }

  if (isAntigravityAvailable(ag)) {
    return {
      decision: "antigravity-pro",
      degradedFrom: null,
      reason: `Antigravity Pro review within budget (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)} both < 70%).`,
    };
  }

  return {
    decision: "local-static-fallback",
    degradedFrom: "antigravity-pro",
    reason: `Antigravity Pro at or above 70% (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)}); skip the non-blocking LLM review and use the local static rule engine.`,
  };
}

function chooseCritical(
  platforms: PlatformUsage,
  consecutiveFailures: number,
): Choice {
  if (consecutiveFailures >= 2) {
    const ag = platforms["antigravity-pro"];
    if (isAntigravityExhausted(ag)) {
      return {
        decision: "local-static-fallback",
        degradedFrom: "antigravity-pro",
        reason: `Two consecutive OpenCode Go failures triggered escalation, but Antigravity Pro is exhausted (5h ${pct(ag.h5)}, weekly ${pct(ag.weekly)}). Use the local static rules.`,
      };
    }
    return {
      decision: "antigravity-pro",
      degradedFrom: "opencode-go",
      reason: `Escalation: OpenCode Go failed twice on the same error, so the blocking critical fix goes to Antigravity Pro${isAntigravityAvailable(ag) ? "" : " (70% skip not applied to blocking escalation)"}.`,
    };
  }

  return chooseRoutine(platforms);
}

/**
 * Route one task. Reads the quota snapshot (or uses the explicit one), applies
 * the three policies, appends an estimated-usage record, and returns the
 * decision with the facts that drove it.
 */
export function route(taskTier: TaskTier, options: RouteOptions = {}): RouteDecision {
  const now = options.now ?? new Date();
  const paths = resolveOrcaPaths();
  const loaded = options.snapshot
    ? {
        snapshot: options.snapshot,
        stale: false,
        source: "file" as const,
        warning: undefined,
      }
    : loadQuotaSnapshot(options.quotaStatePath ?? paths.statePath, now);

  const platforms = loaded.snapshot.platforms;
  const facts = buildFacts(loaded.snapshot, loaded.stale, loaded.warning);

  let choice: Choice;
  if (options.review === "security" && taskTier === "T3_CRITICAL_FIX") {
    choice = chooseCreativeReview(platforms, true);
  } else if (taskTier === "T2_CREATIVE_REVIEW" || options.review === "copy") {
    choice = chooseCreativeReview(platforms, false);
  } else if (taskTier === "T3_CRITICAL_FIX") {
    choice = chooseCritical(platforms, options.consecutiveFailures ?? 0);
  } else {
    choice = chooseRoutine(platforms);
  }

  const estimates =
    choice.decision === "local-static-fallback"
      ? { ...ZERO_USAGE }
      : { ...ESTIMATED_USAGE[choice.decision] };

  const decision: RouteDecision = {
    tier: taskTier,
    decision: choice.decision,
    degradedFrom: choice.degradedFrom,
    reason: choice.reason,
    facts,
    estimates,
    timestamp: now.toISOString(),
  };

  if (options.appendLog !== false) {
    appendUsageRecord(options.usageLogPath ?? paths.usageLogPath, {
      timestamp: decision.timestamp,
      tier: decision.tier,
      decision: decision.decision,
      degradedFrom: decision.degradedFrom,
      estimates: decision.estimates,
      reason: decision.reason,
      snapshotUpdatedAt: decision.facts.snapshotUpdatedAt,
      snapshotStale: decision.facts.stale,
    });
  }

  return decision;
}

/**
 * Route one outbound draft (`post_drafting`).
 *
 * Drafting belongs on Gemini 4 Hydrogen in the Antigravity Chat tab, addressed
 * as `antigravity/gemini-4-hydrogen`, combined with the transcreate-social
 * Skill. The fallback chain when Hydrogen's 5h or weekly window reaches its
 * 70% guard is:
 *   1. `opencode-go/gemini-4-argon` — the only Gemini inside OpenCode;
 *   2. `local-static-fallback` — the zero-cost deterministic rules.
 * T1/T2/T3 tier routing is untouched.
 */
export function routePostDrafting(options: RouteOptions = {}): DraftingDecision {
  const now = options.now ?? new Date();
  const paths = resolveOrcaPaths();
  const loaded = options.snapshot
    ? { snapshot: options.snapshot, stale: false, warning: undefined }
    : loadQuotaSnapshot(options.quotaStatePath ?? paths.statePath, now);

  const platforms = loaded.snapshot.platforms;
  const facts = buildFacts(loaded.snapshot, loaded.stale, loaded.warning);
  const hydrogen = hydrogenUsage(platforms);
  const argon = geminiUsage(platforms);

  let decision: DraftingDecision;
  if (isHydrogenDraftingAvailable(hydrogen)) {
    decision = {
      intent: "post_drafting",
      model: ANTIGRAVITY_DRAFTING_MODEL.model,
      modelId: ANTIGRAVITY_DRAFTING_MODEL.modelId,
      pool: ANTIGRAVITY_DRAFTING_MODEL.pool,
      alias: ANTIGRAVITY_DRAFTING_MODEL.alias,
      degradedFrom: null,
      reason: `Gemini 4 Hydrogen drafting within guard (5h ${pct(hydrogen.h5)} < 70%, weekly ${pct(hydrogen.weekly)} < 70%).`,
      facts,
      estimates: { ...ESTIMATED_DRAFTING_USAGE },
      timestamp: now.toISOString(),
    };
  } else if (isSessionGeminiAvailable(argon)) {
    decision = {
      intent: "post_drafting",
      model: SESSION_DRAFTING_MODEL.model,
      modelId: SESSION_DRAFTING_MODEL.modelId,
      pool: SESSION_DRAFTING_MODEL.pool,
      alias: SESSION_DRAFTING_MODEL.alias,
      degradedFrom: ANTIGRAVITY_DRAFTING_MODEL.pool,
      reason: `Gemini 4 Hydrogen is at or above its 70% guard (5h ${pct(hydrogen.h5)}, weekly ${pct(hydrogen.weekly)}); use the session fallback opencode-go/gemini-4-argon (5h ${pct(argon.h5)}, weekly ${pct(argon.weekly)} both < 70%).`,
      facts,
      estimates: { ...ESTIMATED_DRAFTING_USAGE },
      timestamp: now.toISOString(),
    };
  } else {
    decision = {
      intent: "post_drafting",
      model: "local-static-fallback",
      modelId: "static-rules",
      pool: "local-static-fallback",
      alias: "Local static rules",
      degradedFrom: ANTIGRAVITY_DRAFTING_MODEL.pool,
      reason: `Both Gemini drafting models are guarded: gemini-4-hydrogen at 5h ${pct(hydrogen.h5)} / weekly ${pct(hydrogen.weekly)}, gemini-4-argon at 5h ${pct(argon.h5)} / weekly ${pct(argon.weekly)}. Use the zero-cost local static rules.`,
      facts,
      estimates: { ...ZERO_USAGE },
      timestamp: now.toISOString(),
    };
  }

  if (options.appendLog !== false) {
    appendUsageRecord(options.usageLogPath ?? paths.usageLogPath, {
      timestamp: decision.timestamp,
      tier: "post_drafting",
      intent: "post_drafting",
      decision: decision.pool,
      degradedFrom: decision.degradedFrom,
      estimates: decision.estimates,
      reason: decision.reason,
      snapshotUpdatedAt: decision.facts.snapshotUpdatedAt,
      snapshotStale: decision.facts.stale,
    });
  }

  return decision;
}

export { PLATFORM_LABELS };
export type { UsageWindow };
