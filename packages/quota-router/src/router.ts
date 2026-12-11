import {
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

/** Gemini drafting stays available while 5h and weekly are both <= 70%. */
export function isGeminiDraftingAvailable(usage: UsageWindow): boolean {
  return (
    usage.h5 <= THRESHOLDS.gemini.draftingSkipAbove &&
    usage.weekly <= THRESHOLDS.gemini.draftingSkipAbove
  );
}

/** Gemini drafting windows, falling back to safe defaults for old snapshots. */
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
 * Drafting belongs in the current session on the Gemini model, combined with
 * the transcreate-social Skill, so the default is always
 * `opencode-go/gemini-4-argon`. When either Gemini window is above 70% (or a
 * snapshot says it is exhausted) the route degrades to the existing T2 chain:
 * Antigravity Pro while its 5h and weekly are under 70%, otherwise the local
 * static rule engine. T1/T2/T3 tier routing is untouched.
 */
export function routePostDrafting(options: RouteOptions = {}): DraftingDecision {
  const now = options.now ?? new Date();
  const paths = resolveOrcaPaths();
  const loaded = options.snapshot
    ? { snapshot: options.snapshot, stale: false, warning: undefined }
    : loadQuotaSnapshot(options.quotaStatePath ?? paths.statePath, now);

  const platforms = loaded.snapshot.platforms;
  const facts = buildFacts(loaded.snapshot, loaded.stale, loaded.warning);
  const gemini = geminiUsage(platforms);

  let decision: DraftingDecision;
  if (isGeminiDraftingAvailable(gemini)) {
    decision = {
      intent: "post_drafting",
      model: SESSION_DRAFTING_MODEL.model,
      modelId: SESSION_DRAFTING_MODEL.modelId,
      pool: SESSION_DRAFTING_MODEL.provider,
      alias: SESSION_DRAFTING_MODEL.alias,
      degradedFrom: null,
      reason: `Gemini drafting within guard (5h ${pct(gemini.h5)} <= 70%, weekly ${pct(gemini.weekly)} <= 70%).`,
      facts,
      estimates: { ...ESTIMATED_DRAFTING_USAGE },
      timestamp: now.toISOString(),
    };
  } else {
    facts.protections.push(
      `gemini drafting skipped above 70% (5h ${pct(gemini.h5)}, weekly ${pct(gemini.weekly)})`,
    );
    const review = chooseCreativeReview(platforms, false);
    const local = review.decision === "local-static-fallback";
    decision = {
      intent: "post_drafting",
      model: local ? "local-static-fallback" : "antigravity-pro",
      modelId: local ? "static-rules" : "antigravity-pro",
      pool: review.decision,
      alias: local ? "Local static rules" : "TransCreate-Reviewer",
      degradedFrom: "opencode-go",
      reason: `Gemini drafting is above its 70% guard; ${review.reason}`,
      facts,
      estimates: local ? { ...ZERO_USAGE } : { ...ESTIMATED_USAGE["antigravity-pro"] },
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
