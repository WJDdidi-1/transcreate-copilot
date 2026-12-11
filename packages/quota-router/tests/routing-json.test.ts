import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ANTIGRAVITY_DRAFTING_MODEL,
  DRAFTING_POLICY,
  SAFE_DEFAULT_USAGE,
  SESSION_DRAFTING_MODEL,
  THRESHOLDS,
} from "../src";

/**
 * `.orca/routing.json` is the human-readable mirror of `packages/quota-router`.
 * These tests fail when the two drift, which is how the earlier "Gemini Hydrogen
 * does not exist" policy survived in the docs while the machine could run it.
 */
const routing = JSON.parse(
  readFileSync(new URL("../../../.orca/routing.json", import.meta.url), "utf8"),
) as {
  platforms: Record<string, Record<string, unknown>>;
  snapshot: { safeDefaults: Record<string, { h5: number; weekly: number; d30: number }> };
  thresholds: Record<string, unknown>;
  intents: Array<Record<string, unknown>>;
};

const draftingIntent = routing.intents.find((intent) => intent.id === "post_drafting");

describe(".orca/routing.json parity", () => {
  it("routes post_drafting to the Antigravity Gemini 4 Hydrogen model", () => {
    expect(draftingIntent).toBeDefined();
    expect(draftingIntent?.platform).toBe("antigravity");
    expect(draftingIntent?.model).toBe("antigravity/gemini-4-hydrogen");
    expect(draftingIntent?.modelId).toBe("gemini-4-hydrogen");
    expect(draftingIntent?.defaultPool).toBe("antigravity-gemini");
    expect(draftingIntent?.model).toBe(ANTIGRAVITY_DRAFTING_MODEL.model);
    expect(draftingIntent?.modelId).toBe(ANTIGRAVITY_DRAFTING_MODEL.modelId);
    expect(draftingIntent?.defaultPool).toBe(DRAFTING_POLICY.pool);
  });

  it("declares the Argon then local fallback chain", () => {
    expect(draftingIntent?.fallbackChain).toEqual([
      "opencode-go/gemini-4-argon",
      "local-static-fallback",
    ]);
    expect(draftingIntent?.fallbackChain).toEqual([...DRAFTING_POLICY.fallbackChain]);
    expect(SESSION_DRAFTING_MODEL.model).toBe("opencode-go/gemini-4-argon");
  });

  it("declares the antigravity-gemini platform with h5, weekly and d30 windows", () => {
    const platform = routing.platforms["antigravity-gemini"];
    expect(platform).toMatchObject({
      platform: "antigravity",
      provider: "antigravity",
      model: "antigravity/gemini-4-hydrogen",
      modelId: "gemini-4-hydrogen",
    });
    expect(platform?.windows).toEqual(["h5", "weekly", "d30"]);
    expect(routing.thresholds.antigravityGemini).toMatchObject({
      draftingGuardAtOrAbove: {
        h5: THRESHOLDS.antigravityGemini.draftingGuardAtOrAbove,
        weekly: THRESHOLDS.antigravityGemini.draftingGuardAtOrAbove,
      },
    });
  });

  it("keeps safe defaults aligned with the code", () => {
    expect(routing.snapshot.safeDefaults["antigravity-gemini"]).toEqual(
      SAFE_DEFAULT_USAGE["antigravity-gemini"],
    );
    expect(routing.snapshot.safeDefaults.gemini).toEqual(SAFE_DEFAULT_USAGE.gemini);
  });
});
