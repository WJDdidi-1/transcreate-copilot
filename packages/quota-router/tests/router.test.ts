import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ANTIGRAVITY_DRAFTING_MODEL,
  createSafeDefaultSnapshot,
  isAntigravityAvailable,
  isGeminiDraftingAvailable,
  isHydrogenDraftingAvailable,
  isOpencodeTappedOut,
  isZcodeBurstEligible,
  isZcodeWeeklyProtected,
  loadQuotaSnapshot,
  readUsageLog,
  route,
  routePostDrafting,
  SESSION_DRAFTING_MODEL,
  THRESHOLDS,
  type PlatformUsage,
  type QuotaPlatformId,
  type QuotaSnapshot,
  type UsageWindow,
} from "../src";

const NOW = new Date("2026-12-09T12:00:00.000Z");

let tempDir: string;
let logPath: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "quota-router-"));
  logPath = join(tempDir, "usage-log.jsonl");
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

function usage(partial: Partial<UsageWindow> = {}): UsageWindow {
  return { h5: 10, weekly: 10, d30: 10, ...partial };
}

function snapshot(
  overrides: Partial<Record<QuotaPlatformId | "gemini", Partial<UsageWindow>>> = {},
): QuotaSnapshot {
  const platforms: PlatformUsage = {
    "opencode-go": usage(overrides["opencode-go"]),
    "antigravity-pro": usage(overrides["antigravity-pro"]),
    "zcode-max": usage(overrides["zcode-max"]),
  };
  const hydrogen = overrides["antigravity-gemini"];
  if (hydrogen) {
    platforms["antigravity-gemini"] = usage(hydrogen);
  }
  if (overrides.gemini) {
    platforms.gemini = usage(overrides.gemini);
  }
  return {
    updatedAt: NOW.toISOString(),
    platforms,
  };
}

function decide(
  tier: "T1_ROUTINE" | "T2_CREATIVE_REVIEW" | "T3_CRITICAL_FIX",
  overrides: Partial<Record<QuotaPlatformId, Partial<UsageWindow>>> = {},
  options: Parameters<typeof route>[1] = {},
) {
  return route(tier, {
    snapshot: snapshot(overrides),
    usageLogPath: logPath,
    now: NOW,
    appendLog: false,
    ...options,
  });
}

describe("OpenCode Go 80% / 85% boundaries", () => {
  it("keeps OpenCode Go at exactly 80% 5h and 85% 30d", () => {
    expect(isOpencodeTappedOut({ h5: 80, weekly: 99, d30: 85 })).toBe(false);
    expect(decide("T1_ROUTINE", { "opencode-go": { h5: 80, weekly: 99, d30: 85 } }).decision).toBe(
      "opencode-go",
    );
  });

  it("degrades above 80% 5h", () => {
    expect(isOpencodeTappedOut({ h5: 80.1, weekly: 0, d30: 0 })).toBe(true);
    expect(decide("T1_ROUTINE", { "opencode-go": { h5: 80.1, d30: 0 } }).decision).toBe("zcode-max");
  });

  it("degrades above 85% 30d", () => {
    expect(isOpencodeTappedOut({ h5: 0, weekly: 0, d30: 85.1 })).toBe(true);
    expect(decide("T1_ROUTINE", { "opencode-go": { h5: 0, d30: 85.1 } }).decision).toBe("zcode-max");
  });
});

describe("Antigravity Pro 70% review gate", () => {
  it("uses Antigravity Pro below 70% on both windows", () => {
    expect(isAntigravityAvailable({ h5: 69.9, weekly: 69.9, d30: 0 })).toBe(true);
    expect(decide("T2_CREATIVE_REVIEW", { "antigravity-pro": { h5: 69.9, weekly: 69.9 } }).decision).toBe(
      "antigravity-pro",
    );
  });

  it("skips non-blocking review at exactly 70% 5h and falls back locally", () => {
    const decision = decide("T2_CREATIVE_REVIEW", { "antigravity-pro": { h5: 70, weekly: 20 } });
    expect(decision.decision).toBe("local-static-fallback");
    expect(decision.degradedFrom).toBe("antigravity-pro");
    expect(decision.estimates).toEqual({ h5: 0, weekly: 0, d30: 0 });
  });

  it("skips non-blocking review at exactly 70% weekly and falls back locally", () => {
    expect(decide("T2_CREATIVE_REVIEW", { "antigravity-pro": { h5: 10, weekly: 70 } }).decision).toBe(
      "local-static-fallback",
    );
  });

  it("uses T3 security review at >=70% because blocking review bypasses the skip", () => {
    const decision = decide(
      "T3_CRITICAL_FIX",
      { "antigravity-pro": { h5: 72, weekly: 80 } },
      { review: "security" },
    );
    expect(decision.decision).toBe("antigravity-pro");
    expect(decision.reason).toContain("blocking");
  });
});

describe("ZCode weekly protection and 5h emergency reserve", () => {
  it("protects the weekly quota at exactly 75%", () => {
    expect(isZcodeWeeklyProtected({ h5: 0, weekly: 75, d30: 0 })).toBe(true);
    expect(
      decide("T1_ROUTINE", {
        "opencode-go": { h5: 90 },
        "zcode-max": { h5: 10, weekly: 75 },
      }).decision,
    ).toBe("local-static-fallback");
  });

  it("requires more than 25% weekly remaining (weekly < 75%)", () => {
    expect(isZcodeBurstEligible({ h5: 0, weekly: 74.9, d30: 0 })).toBe(true);
    expect(isZcodeBurstEligible({ h5: 0, weekly: 75, d30: 0 })).toBe(false);
  });

  it("requires more than 40% 5h remaining (h5 < 60%)", () => {
    expect(isZcodeBurstEligible({ h5: 59.9, weekly: 0, d30: 0 })).toBe(true);
    expect(isZcodeBurstEligible({ h5: 60, weekly: 0, d30: 0 })).toBe(false);
  });

  it("routes a tapped-out builder to ZCode only when both emergency conditions hold", () => {
    expect(
      decide("T1_ROUTINE", {
        "opencode-go": { h5: 81 },
        "zcode-max": { h5: 59.9, weekly: 74.9 },
      }).decision,
    ).toBe("zcode-max");

    expect(
      decide("T1_ROUTINE", {
        "opencode-go": { h5: 81 },
        "zcode-max": { h5: 60, weekly: 74.9 },
      }).decision,
    ).toBe("local-static-fallback");

    expect(
      decide("T1_ROUTINE", {
        "opencode-go": { h5: 81 },
        "zcode-max": { h5: 59.9, weekly: 75 },
      }).decision,
    ).toBe("local-static-fallback");
  });
});

describe("T3 escalation", () => {
  it("keeps OpenCode Go after a single failure", () => {
    const decision = decide("T3_CRITICAL_FIX", {}, { consecutiveFailures: 1 });
    expect(decision.decision).toBe("opencode-go");
    expect(decision.degradedFrom).toBeNull();
  });

  it("escalates to Antigravity Pro after two failures on the same error", () => {
    const decision = decide(
      "T3_CRITICAL_FIX",
      { "antigravity-pro": { h5: 75, weekly: 75 } },
      { consecutiveFailures: 2 },
    );
    expect(decision.decision).toBe("antigravity-pro");
    expect(decision.degradedFrom).toBe("opencode-go");
    expect(decision.reason).toContain("failed twice");
  });

  it("falls back locally when escalation finds Antigravity exhausted", () => {
    const decision = decide(
      "T3_CRITICAL_FIX",
      { "antigravity-pro": { h5: 100, weekly: 100 } },
      { consecutiveFailures: 2 },
    );
    expect(decision.decision).toBe("local-static-fallback");
  });

  it("degrades an ordinary critical fix like routine work", () => {
    const decision = decide("T3_CRITICAL_FIX", { "opencode-go": { h5: 90 }, "zcode-max": { h5: 20 } });
    expect(decision.decision).toBe("zcode-max");
    expect(decision.degradedFrom).toBe("opencode-go");
  });
});

describe("post_drafting on Gemini 4 Hydrogen", () => {
  function draft(
    overrides: Partial<Record<QuotaPlatformId | "gemini", Partial<UsageWindow>>> = {},
    options: Parameters<typeof routePostDrafting>[0] = {},
  ) {
    return routePostDrafting({
      snapshot: snapshot(overrides),
      usageLogPath: logPath,
      now: NOW,
      appendLog: false,
      ...options,
    });
  }

  it("routes drafting to antigravity/gemini-4-hydrogen by default", () => {
    const decision = draft();
    expect(decision.intent).toBe("post_drafting");
    expect(decision.model).toBe("antigravity/gemini-4-hydrogen");
    expect(decision.modelId).toBe("gemini-4-hydrogen");
    expect(decision.pool).toBe("antigravity-gemini");
    expect(decision.alias).toBe("Gemini 4 Hydrogen");
    expect(decision.degradedFrom).toBeNull();
    expect(ANTIGRAVITY_DRAFTING_MODEL.model).toBe("antigravity/gemini-4-hydrogen");
    expect(ANTIGRAVITY_DRAFTING_MODEL.modelId).toBe("gemini-4-hydrogen");
  });

  it("keeps Hydrogen below the 70% guard on either window", () => {
    expect(isHydrogenDraftingAvailable({ h5: 69.9, weekly: 69.9, d30: 90 })).toBe(true);
    expect(draft({ "antigravity-gemini": { h5: 69.9, weekly: 69.9 } }).model).toBe(
      "antigravity/gemini-4-hydrogen",
    );
  });

  it("falls back to opencode-go/gemini-4-argon at exactly 70% 5h", () => {
    expect(isHydrogenDraftingAvailable({ h5: 70, weekly: 0, d30: 0 })).toBe(false);
    const decision = draft({ "antigravity-gemini": { h5: 70, weekly: 20 } });
    expect(decision.model).toBe("opencode-go/gemini-4-argon");
    expect(decision.modelId).toBe("gemini-4-argon");
    expect(decision.pool).toBe("opencode-go");
    expect(decision.degradedFrom).toBe("antigravity-gemini");
    expect(decision.reason).toContain("70% guard");
    expect(decision.facts.protections.join(" ")).toContain("gemini-4-hydrogen drafting guarded");
  });

  it("falls back to Argon at exactly 70% weekly", () => {
    expect(draft({ "antigravity-gemini": { h5: 10, weekly: 70 } }).model).toBe(
      "opencode-go/gemini-4-argon",
    );
  });

  it("falls back to local static rules when Hydrogen and Argon are both guarded", () => {
    const decision = draft({
      "antigravity-gemini": { h5: 80, weekly: 30 },
      gemini: { h5: 75, weekly: 20 },
    });
    expect(decision.model).toBe("local-static-fallback");
    expect(decision.modelId).toBe("static-rules");
    expect(decision.pool).toBe("local-static-fallback");
    expect(decision.degradedFrom).toBe("antigravity-gemini");
    expect(decision.estimates).toEqual({ h5: 0, weekly: 0, d30: 0 });
    expect(decision.reason).toContain("Both Gemini drafting models are guarded");
  });

  it("keeps Argon available when only the Antigravity Hydrogen pool is exhausted", () => {
    const decision = draft({
      "antigravity-gemini": { h5: 100, weekly: 100 },
      gemini: { h5: 10, weekly: 10 },
    });
    expect(decision.model).toBe("opencode-go/gemini-4-argon");
    expect(decision.pool).toBe("opencode-go");
  });

  it("uses safe Hydrogen defaults when the snapshot omits the drafting keys", () => {
    const decision = draft();
    expect(decision.facts.stale).toBe(false);
    expect(decision.model).toBe("antigravity/gemini-4-hydrogen");

    const missing = routePostDrafting({
      quotaStatePath: join(tempDir, "absent.json"),
      usageLogPath: logPath,
      now: NOW,
      appendLog: false,
    });
    expect(missing.model).toBe("antigravity/gemini-4-hydrogen");
    expect(missing.facts.stale).toBe(true);
  });

  it("appends an intent-tagged drafting record without changing tier routes", () => {
    const decision = routePostDrafting({
      snapshot: snapshot({ "antigravity-gemini": { h5: 90 } }),
      usageLogPath: logPath,
      now: NOW,
    });
    expect(decision.model).toBe("opencode-go/gemini-4-argon");
    const records = readUsageLog(logPath);
    expect(records.at(-1)).toMatchObject({
      tier: "post_drafting",
      intent: "post_drafting",
      decision: "opencode-go",
      degradedFrom: "antigravity-gemini",
    });

    // T1/T2/T3 keep their pre-existing decisions.
    expect(decide("T1_ROUTINE").decision).toBe("opencode-go");
    expect(decide("T2_CREATIVE_REVIEW").decision).toBe("antigravity-pro");
    expect(decide("T3_CRITICAL_FIX").decision).toBe("opencode-go");
  });

  it("keeps the deprecated Gemini availability helper aligned with Argon", () => {
    expect(isGeminiDraftingAvailable({ h5: 69.9, weekly: 69.9, d30: 0 })).toBe(true);
    expect(isGeminiDraftingAvailable({ h5: 70, weekly: 0, d30: 0 })).toBe(false);
    expect(SESSION_DRAFTING_MODEL.model).toBe("opencode-go/gemini-4-argon");
  });
});

describe("safe defaults", () => {
  it("uses conservative defaults when the snapshot is missing", () => {
    const missing = join(tempDir, "absent.json");
    const loaded = loadQuotaSnapshot(missing, NOW);
    expect(loaded.source).toBe("safe-defaults");
    expect(loaded.stale).toBe(true);
    expect(loaded.snapshot.platforms["antigravity-pro"]).toEqual({ h5: 70, weekly: 70, d30: 50 });

    const routine = route("T1_ROUTINE", {
      quotaStatePath: missing,
      usageLogPath: logPath,
      now: NOW,
      appendLog: false,
    });
    expect(routine.decision).toBe("opencode-go");
    expect(routine.facts.stale).toBe(true);
    expect(routine.facts.protections.join(" ")).toContain("safe defaults");

    const review = route("T2_CREATIVE_REVIEW", {
      quotaStatePath: missing,
      usageLogPath: logPath,
      now: NOW,
      appendLog: false,
    });
    expect(review.decision).toBe("local-static-fallback");
  });

  it("uses safe defaults when the snapshot is stale", () => {
    const statePath = join(tempDir, "stale.json");
    const old = new Date(NOW.getTime() - THRESHOLDS.stalenessMs - 1).toISOString();
    writeFileSync(
      statePath,
      JSON.stringify({
        updatedAt: old,
        platforms: {
          "opencode-go": { h5: 0, weekly: 0, d30: 0 },
          "antigravity-pro": { h5: 0, weekly: 0, d30: 0 },
          "zcode-max": { h5: 0, weekly: 0, d30: 0 },
        },
      }),
    );
    const loaded = loadQuotaSnapshot(statePath, NOW);
    expect(loaded.stale).toBe(true);
    expect(loaded.snapshot.platforms["opencode-go"].h5).toBe(50);
    expect(loaded.warning).toContain("stale");
  });

  it("uses safe defaults for corrupt snapshots", () => {
    const statePath = join(tempDir, "corrupt.json");
    writeFileSync(statePath, "{not json");
    const loaded = loadQuotaSnapshot(statePath, NOW);
    expect(loaded.source).toBe("safe-defaults");
    expect(loaded.stale).toBe(true);
  });

  it("accepts a fresh, schema-valid snapshot", () => {
    const statePath = join(tempDir, "fresh.json");
    const fresh = snapshot({ "opencode-go": { h5: 20 } });
    writeFileSync(statePath, JSON.stringify(fresh));
    const loaded = loadQuotaSnapshot(statePath, NOW);
    expect(loaded.source).toBe("file");
    expect(loaded.stale).toBe(false);
    expect(loaded.snapshot.platforms["opencode-go"].h5).toBe(20);
  });

  it("exposes the documented safe-default snapshot", () => {
    const defaults = createSafeDefaultSnapshot(NOW);
    expect(defaults.platforms["zcode-max"]).toEqual({ h5: 60, weekly: 75, d30: 50 });
  });
});

describe("usage log", () => {
  it("appends one complete record per decision without rewriting history", () => {
    writeFileSync(logPath, `${JSON.stringify({ marker: "first" })}\n`);
    const first = route("T1_ROUTINE", {
      snapshot: snapshot({ "opencode-go": { h5: 81 }, "zcode-max": { h5: 20 } }),
      usageLogPath: logPath,
      now: NOW,
    });
    const second = route("T2_CREATIVE_REVIEW", {
      snapshot: snapshot(),
      usageLogPath: logPath,
      now: NOW,
    });

    const lines = readFileSync(logPath, "utf8").trim().split("\n");
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[0] ?? "")).toEqual({ marker: "first" });

    const records = readUsageLog(logPath).slice(1);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      timestamp: NOW.toISOString(),
      tier: "T1_ROUTINE",
      decision: "zcode-max",
      degradedFrom: "opencode-go",
      estimates: { h5: 4, weekly: 1.5, d30: 0.75 },
      snapshotStale: false,
    });
    expect(records[1]).toMatchObject({
      tier: "T2_CREATIVE_REVIEW",
      decision: "antigravity-pro",
      degradedFrom: null,
    });

    expect(first.decision).toBe("zcode-max");
    expect(second.decision).toBe("antigravity-pro");
  });
});

describe("facts", () => {
  it("reports every active protection with the numbers behind it", () => {
    const decision = decide(
      "T1_ROUTINE",
      {
        "opencode-go": { h5: 90, d30: 90 },
        "antigravity-pro": { h5: 70, weekly: 75 },
        "zcode-max": { h5: 70, weekly: 80 },
      },
      { appendLog: false },
    );
    const notes = decision.facts.protections.join(" | ");
    expect(notes).toContain("opencode-go tapped out");
    expect(notes).toContain("antigravity-pro review skipped");
    expect(notes).toContain("zcode-max weekly protection active");
    expect(notes).toContain("zcode-max 5h reserve at or below 40%");
  });
});

describe("platform type helper", () => {
  it("keeps the platform key set stable", () => {
    const platforms: PlatformUsage = snapshot().platforms;
    expect(Object.keys(platforms).sort()).toEqual(["antigravity-pro", "opencode-go", "zcode-max"]);
  });
});
