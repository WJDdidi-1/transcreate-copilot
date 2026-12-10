import { describe, expect, it } from "vitest";
import { buildCompactRewritePrompt, type TranscreateInput } from "../src";

const base: TranscreateInput = {
  sourceText: "我们做了一个小工具，希望大家试试。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit",
  tone: "casual",
  targetLang: "English",
};

describe("compact on-device rewrite prompt", () => {
  it("asks for exactly one plain paragraph", () => {
    const { system, user } = buildCompactRewritePrompt(base);

    expect(system).toContain("exactly one rewritten paragraph");
    expect(system).toContain("no JSON");
    expect(user).toContain("Draft:");
    expect(user).toContain(base.sourceText);
  });

  it("includes platform, tone, and target-language hints", () => {
    const { user } = buildCompactRewritePrompt({
      ...base,
      tone: "technical",
      targetLang: "Japanese",
    });

    expect(user).toContain("Platform: Reddit");
    expect(user).toContain("Tone: technical");
    expect(user).toContain("evidence-first");
    expect(user).toContain("Language: Japanese");
  });

  it("stays short and never injects the full rule tables or JSON schema", () => {
    const { system, user } = buildCompactRewritePrompt(base);
    const prompt = `${system}\n${user}`;

    expect(prompt.length).toBeLessThan(1_200);
    expect(prompt).not.toContain("culturalWarnings");
    expect(prompt).not.toContain("detectedAiCliches");
    expect(prompt).not.toContain("whyItWorks");
    expect(prompt).not.toContain('"variants"');
    expect(prompt).not.toContain("```");
    expect(prompt).not.toContain("Banned AI");
    expect(prompt).not.toContain("Community culture and unwritten rules");
  });

  it("falls back to the community's native language without an override", () => {
    const { user } = buildCompactRewritePrompt({ ...base, targetLang: undefined });
    expect(user).toContain("community's native language");
  });

  it("rejects an empty draft through the shared input schema", () => {
    expect(() => buildCompactRewritePrompt({ ...base, sourceText: "  " })).toThrow();
  });
});
