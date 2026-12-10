import { describe, expect, it } from "vitest";
import { auditSocialPost } from "../src/tools/audit.js";
import { platformIdSchema } from "../src/types.js";

const CLEAN_REDDIT = `I kept losing about an hour a day turning messy meeting notes into tickets, so I built a small tool that does that one thing.

It is free while I figure out whether this is a me problem or a real one. The first version tried to summarize everything and was useless.

Curious how other people handle the notes-to-tickets gap.`;

const BAD_X = `We are thrilled to announce our revolutionary AI-powered game-changer! In today's fast-paced world, our seamless integration will 10x your productivity. Sign up now, limited time offer! #AI #SaaS #startup #productivity`;

describe("audit_social_post", () => {
  it("passes clean, specific copy with a perfect score", () => {
    const result = auditSocialPost({ text: CLEAN_REDDIT, platform: "reddit" });
    expect(result.pass).toBe(true);
    expect(result.score).toBe(100);
    expect(result.issues).toEqual([]);
    expect(result.summary).toContain("pass");
  });

  it("fails known bad launch copy and reports clichés with suggestions", () => {
    const result = auditSocialPost({ text: BAD_X, platform: "x" });
    expect(result.pass).toBe(false);
    expect(result.score).toBeLessThan(60);
    const ruleIds = result.issues.map((issue) => issue.ruleId);
    expect(ruleIds).toContain("ai-cliche");
    expect(ruleIds).toContain("platform.hashtag-spam");
    expect(result.issues.some((issue) => issue.severity === "critical")).toBe(true);
    const thrilled = result.issues.find((issue) => issue.excerpt.includes("thrilled"));
    expect(thrilled?.suggestion.length).toBeGreaterThan(10);
    expect(thrilled?.index).toBeGreaterThanOrEqual(0);
  });

  it("marks a single critical cliché as a fail even when the score is above the threshold", () => {
    const result = auditSocialPost({
      text: "I built a small notes tool. It is fast. Thrilled to announce it today.",
      platform: "reddit",
    });
    expect(result.issues.some((issue) => issue.severity === "critical")).toBe(true);
    expect(result.pass).toBe(false);
    expect(result.summary).toContain("critical");
  });

  it("rejects empty text and missing input", () => {
    expect(() => auditSocialPost({ text: "", platform: "reddit" })).toThrow();
    expect(() => auditSocialPost({ platform: "reddit" } as never)).toThrow();
    expect(() => auditSocialPost({ text: "hello", platform: "myspace" } as never)).toThrow();
  });

  it("handles punctuation-only text without crashing", () => {
    const result = auditSocialPost({ text: "!!!???……", platform: "reddit" });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0);
    expect(result.issues[0]?.ruleId).toBe("content.empty");
  });

  it("handles very long text and reports the platform limit", () => {
    const result = auditSocialPost({ text: "word ".repeat(5_000), platform: "hackernews" });
    expect(result.pass).toBe(false);
    expect(result.issues.some((issue) => issue.ruleId === "platform.length")).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("rejects input above the hard input cap instead of truncating it", () => {
    expect(() =>
      auditSocialPost({ text: "a".repeat(120_001), platform: "reddit" }),
    ).toThrow();
  });

  it("accepts every supported platform and returns the same output contract", () => {
    for (const platform of platformIdSchema.options) {
      const result = auditSocialPost({ text: CLEAN_REDDIT, platform });
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
      expect(typeof result.pass).toBe("boolean");
      expect(Array.isArray(result.issues)).toBe(true);
      expect(result.summary.length).toBeGreaterThan(10);
    }
  });

  it("flags Reddit link drops and self-promotion without disclosure", () => {
    const result = auditSocialPost({
      text: "My tool is live. Check it out at https://example.com and https://example.com/pricing https://example.com/demo",
      platform: "reddit",
    });
    const rules = result.issues.map((issue) => issue.ruleId);
    expect(rules).toContain("reddit.affiliation");
    expect(rules).toContain("platform.link-first");
    expect(result.pass).toBe(false);
  });

  it("flags the HN signup-wall and Show HN title rules", () => {
    const wall = auditSocialPost({
      text: "Show HN: A launch checker. Join the waitlist and sign up to try it.",
      platform: "hackernews",
    });
    expect(wall.issues.some((issue) => issue.ruleId === "hackernews.signup-wall")).toBe(true);
    expect(wall.pass).toBe(false);

    const format = auditSocialPost({
      text: "Show HN A launch checker with no colon",
      platform: "hackernews",
    });
    expect(format.issues.some((issue) => issue.ruleId === "hackernews.show-hn-format")).toBe(true);
  });

  it("flags X hashtag walls and Product Hunt vote pods", () => {
    const x = auditSocialPost({ text: "Ship it #ai #saas #startup #buildinpublic", platform: "x" });
    expect(x.issues.some((issue) => issue.ruleId === "x.hashtag-wall")).toBe(true);

    const ph = auditSocialPost({
      text: "We are live! Join our vote pod and get a launch-day deal.",
      platform: "producthunt",
    });
    expect(ph.issues.some((issue) => issue.ruleId === "producthunt.vote-pod")).toBe(true);
  });

  it("flags Dev.to affiliate disclosure and clickbait", () => {
    const result = auditSocialPost({
      text: "You won't believe this one trick. My affiliate link is in the post.",
      platform: "devto",
    });
    const rules = result.issues.map((issue) => issue.ruleId);
    expect(rules).toContain("devto.clickbait");
    expect(rules).toContain("devto.undisclosed-affiliate");
  });

  it("is deterministic for the same input", () => {
    const first = auditSocialPost({ text: BAD_X, platform: "x" });
    const second = auditSocialPost({ text: BAD_X, platform: "x" });
    expect(second).toEqual(first);
  });

  it("keeps issues ordered by character index", () => {
    const result = auditSocialPost({ text: BAD_X, platform: "x" });
    const indexes = result.issues.map((issue) => issue.index);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  });
});
