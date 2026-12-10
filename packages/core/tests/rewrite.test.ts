import { describe, expect, it } from "vitest";
import {
  buildRewritePrompts,
  rewriteInputSchema,
  rewriteResponseSchema,
} from "../src";

const base = {
  sourceText: "我们做了一个小工具，希望大家试试。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit" as const,
  tone: "casual" as const,
};

describe("rewrite prompt", () => {
  it("asks for exactly three field-ready variants", () => {
    const { system, user } = buildRewritePrompts(base);
    expect(system).toContain("strict JSON only");
    expect(user).toContain("Exactly 3 variants");
    expect(user).toContain("no commentary");
    expect(user).toContain("SOURCE DRAFT");
    expect(user).toContain(base.sourceText);
  });

  it("writes in the requested output language", () => {
    const { system, user } = buildRewritePrompts({ ...base, targetLang: "Japanese" });
    expect(system).toContain("You write in Japanese");
    expect(user).toContain("OUTPUT LANGUAGE: Japanese");
  });

  it("falls back to the community's native language without an override", () => {
    const { system, user } = buildRewritePrompts(base);
    expect(system).toContain("community's native language");
    expect(user).toContain("OUTPUT LANGUAGE: the community's native language");
  });

  it("carries platform rules, tone guidance, persona, and context", () => {
    const { user } = buildRewritePrompts({
      ...base,
      tone: "technical",
      personaBio: "Indie developer in Shanghai.",
      contextSnippet: "A thread about note-taking.",
    });
    expect(user).toContain("Reddit");
    expect(user).toContain("TONE: technical");
    expect(user).toContain("Indie developer in Shanghai.");
    expect(user).toContain("A thread about note-taking.");
  });
});

describe("rewrite schemas", () => {
  it("accepts optional targetLang and rejects unknown platforms", () => {
    expect(rewriteInputSchema.safeParse({ ...base, targetLang: "German" }).success).toBe(true);
    expect(rewriteInputSchema.safeParse({ ...base, targetPlatform: "myspace" }).success).toBe(false);
    expect(rewriteInputSchema.safeParse({ ...base, sourceText: "  " }).success).toBe(false);
  });

  it("requires exactly three non-empty variants", () => {
    const variant = { label: "Direct", text: "Hello" };
    expect(rewriteResponseSchema.safeParse({ variants: [variant, variant, variant] }).success).toBe(
      true,
    );
    expect(rewriteResponseSchema.safeParse({ variants: [variant] }).success).toBe(false);
    expect(
      rewriteResponseSchema.safeParse({
        variants: [variant, variant, { label: "Empty", text: "" }],
      }).success,
    ).toBe(false);
  });
});
