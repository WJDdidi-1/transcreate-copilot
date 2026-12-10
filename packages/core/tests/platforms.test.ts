import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUICK_PLATFORM,
  extractHostname,
  getPlatformById,
  hostMatchesPattern,
  isPlatformId,
  platformRuleListSchema,
  platformRules,
  resolvePlatform,
  resolveQuickPlatformId,
} from "../src";

describe("platform registry", () => {
  it("contains five schema-valid rules with distinct ids", () => {
    expect(() => platformRuleListSchema.parse(platformRules)).not.toThrow();
    expect(platformRules.map((rule) => rule.id).sort()).toEqual([
      "devto",
      "hackernews",
      "producthunt",
      "reddit",
      "x",
    ]);
  });

  it("ships the required high-frequency AI clichés in every blacklist", () => {
    const required = [
      "thrilled to announce",
      "game-changer",
      "delve into",
      "elevate your workflow",
      "in today's fast-paced world",
    ];
    for (const rule of platformRules) {
      for (const phrase of required) {
        expect(rule.bannedAiPhrases).toContain(phrase);
      }
    }
  });

  it("contains culture, structure, and red-flag guidance for every platform", () => {
    for (const rule of platformRules) {
      expect(rule.communityCulture.length).toBeGreaterThan(3);
      expect(rule.structureGuidelines.length).toBeGreaterThan(3);
      expect(rule.redFlags.length).toBeGreaterThan(3);
      expect(rule.hostPatterns.length).toBeGreaterThan(0);
    }
  });

  it("resolves reddit domains and arbitrary subdomains", () => {
    expect(resolvePlatform("https://www.reddit.com/r/webdev/comments/abc")?.id).toBe("reddit");
    expect(resolvePlatform("https://old.reddit.com/r/programming")?.id).toBe("reddit");
    expect(resolvePlatform("reddit.com/r/SideProject")?.id).toBe("reddit");
    expect(resolvePlatform("https://redd.it/abc123")?.id).toBe("reddit");
  });

  it("aliases twitter.com to X, including the www and mobile subdomains", () => {
    expect(resolvePlatform("https://twitter.com/someone/status/1")?.id).toBe("x");
    expect(resolvePlatform("https://www.twitter.com/someone")?.id).toBe("x");
    expect(resolvePlatform("https://mobile.twitter.com/someone")?.id).toBe("x");
    expect(resolvePlatform("https://x.com/someone/status/1")?.id).toBe("x");
    expect(resolvePlatform("https://www.x.com/someone")?.id).toBe("x");
  });

  it("resolves Product Hunt hosts", () => {
    expect(resolvePlatform("https://www.producthunt.com/products/foo")?.id).toBe("producthunt");
    expect(resolvePlatform("producthunt.com/launches?period=day")?.id).toBe("producthunt");
    expect(resolvePlatform("https://blog.producthunt.com/post")?.id).toBe("producthunt");
  });

  it("resolves Hacker News and Dev.to hosts", () => {
    expect(resolvePlatform("https://news.ycombinator.com/item?id=1")?.id).toBe("hackernews");
    expect(resolvePlatform("news.ycombinator.com/show")?.id).toBe("hackernews");
    expect(resolvePlatform("https://hn.algolia.com/?q=transcreate")?.id).toBe("hackernews");
    expect(resolvePlatform("https://dev.to/author/how-to-transcreate")?.id).toBe("devto");
    expect(resolvePlatform("dev.to/t/launch")?.id).toBe("devto");
  });

  it("returns undefined for unknown, malformed, or lookalike hosts", () => {
    expect(resolvePlatform("https://example.com")).toBeUndefined();
    expect(resolvePlatform("https://notreddit.com")).toBeUndefined();
    expect(resolvePlatform("https://reddit.com.evil.example/path")).toBeUndefined();
    expect(resolvePlatform("")).toBeUndefined();
    expect(resolvePlatform("   ")).toBeUndefined();
    expect(resolvePlatform("https://")).toBeUndefined();
    expect(resolvePlatform("javascript:alert(1)")).toBeUndefined();
  });

  it("normalizes casing, trailing dots, and ports", () => {
    expect(extractHostname("HTTPS://WWW.REDDIT.COM:443/r/test")).toBe("reddit.com");
    expect(extractHostname("https://Reddit.Com./r/test")).toBe("reddit.com");
    expect(resolvePlatform("https://WWW.PRODUCTHUNT.COM")?.id).toBe("producthunt");
  });

  it("matches exact hosts and subdomains only", () => {
    expect(hostMatchesPattern("www.reddit.com", "reddit.com")).toBe(true);
    expect(hostMatchesPattern("reddit.com", "reddit.com")).toBe(true);
    expect(hostMatchesPattern("reddit.com.evil.com", "reddit.com")).toBe(false);
    expect(hostMatchesPattern("fake-reddit.com", "reddit.com")).toBe(false);
    expect(hostMatchesPattern("reddit.com", "notreddit.com")).toBe(false);
  });

  it("returns the full rule object by id", () => {
    expect(getPlatformById("reddit").name).toBe("Reddit");
    expect(getPlatformById("x").hostPatterns).toContain("twitter.com");
    expect(getPlatformById("producthunt").hostPatterns).toContain("producthunt.com");
    expect(getPlatformById("hackernews").hostPatterns).toContain("news.ycombinator.com");
    expect(getPlatformById("devto").hostPatterns).toContain("dev.to");
  });
});

describe("quick transcreate default platform", () => {
  it("prefers the active tab's community", () => {
    expect(resolveQuickPlatformId("https://www.reddit.com/r/webdev", "x")).toBe("reddit");
    expect(resolveQuickPlatformId("https://x.com/home", "reddit")).toBe("x");
    expect(resolveQuickPlatformId("https://www.producthunt.com/", undefined)).toBe("producthunt");
  });

  it("falls back to the last choice, then Reddit", () => {
    expect(resolveQuickPlatformId("https://example.com", "producthunt")).toBe("producthunt");
    expect(resolveQuickPlatformId("https://example.com", "nope")).toBe(DEFAULT_QUICK_PLATFORM);
    expect(resolveQuickPlatformId(undefined, undefined)).toBe("reddit");
    expect(resolveQuickPlatformId("", "")).toBe("reddit");
  });

  it("validates platform ids for storage and UI state", () => {
    expect(isPlatformId("x")).toBe(true);
    expect(isPlatformId("reddit")).toBe(true);
    expect(isPlatformId("producthunt")).toBe(true);
    expect(isPlatformId("hackernews")).toBe(true);
    expect(isPlatformId("devto")).toBe(true);
    expect(isPlatformId("twitter")).toBe(false);
    expect(isPlatformId(undefined)).toBe(false);
  });
});
