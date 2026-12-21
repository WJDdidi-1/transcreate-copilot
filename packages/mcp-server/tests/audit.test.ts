import { describe, expect, it } from "vitest";
import { auditSocialPost } from "../src/tools/audit.js";
import { platformIdSchema } from "../src/types.js";

const CLEAN_REDDIT = `I kept losing about an hour a day turning messy meeting notes into tickets, so I built a small tool that does that one thing.

It is free while I figure out whether this is a me problem or a real one. The first version tried to summarize everything and was useless.

Curious how other people handle the notes-to-tickets gap.`;

const BAD_X = `We are thrilled to announce our revolutionary AI-powered game-changer! In today's fast-paced world, our seamless integration will 10x your productivity. Sign up now, limited time offer! #AI #SaaS #startup #productivity`;

describe("audit_social_post", () => {
  it("passes clean, specific copy near the top of the scale", () => {
    const result = auditSocialPost({ text: CLEAN_REDDIT, platform: "reddit" });
    expect(result.pass).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(95);
    expect(result.score).toBeLessThanOrEqual(100);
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

  it("does not flag negated signup walls in Show HN copy", () => {
    const copy = `Show HN: A tiny static site generator for notes

No signup wall, no waitlist, no account. The demo is the repo itself.`;
    const result = auditSocialPost({ text: copy, platform: "hackernews" });
    expect(result.issues.filter((issue) => issue.severity === "critical")).toEqual([]);
    expect(result.issues.some((issue) => issue.ruleId === "hackernews.signup-wall")).toBe(false);
    expect(result.pass).toBe(true);
  });

  it("still flags each real signup gate on Show HN", () => {
    for (const gate of [
      "Show HN: A launch checker. Sign up to try it.",
      "Show HN: A launch checker. Join the waitlist.",
      "Show HN: A launch checker. Request a demo.",
    ]) {
      const result = auditSocialPost({ text: gate, platform: "hackernews" });
      const critical = result.issues.filter(
        (issue) => issue.ruleId === "hackernews.signup-wall" && issue.severity === "critical",
      );
      expect(critical.length, gate).toBeGreaterThan(0);
      expect(result.pass).toBe(false);
    }
  });

  it("keeps an unnegated gate after a negated one as critical", () => {
    const result = auditSocialPost({
      text: "Show HN: A notes tool. No waitlist, but you must sign up to see the demo.",
      platform: "hackernews",
    });
    const critical = result.issues.filter(
      (issue) => issue.ruleId === "hackernews.signup-wall" && issue.severity === "critical",
    );
    expect(critical.length).toBeGreaterThan(0);
    expect(result.pass).toBe(false);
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

  describe("quoted and illustrative examples", () => {
    it("downgrades a straight double-quoted cliché to info and still passes", () => {
      const result = auditSocialPost({
        text: 'Our linter flags "thrilled to announce" before you publish a launch post.',
        platform: "x",
      });
      const cliche = result.issues.find((entry) => entry.ruleId === "ai-cliche");
      expect(cliche?.severity).toBe("info");
      expect(cliche?.quoted).toBe(true);
      expect(result.issues.some((entry) => entry.severity === "critical")).toBe(false);
      expect(result.pass).toBe(true);
    });

    it("downgrades curly-quoted clichés to info", () => {
      const result = auditSocialPost({
        text: "This tool catches “thrilled to announce” and “game-changer” in a draft.",
        platform: "x",
      });
      const cliches = result.issues.filter((entry) => entry.ruleId === "ai-cliche");
      expect(cliches.length).toBeGreaterThanOrEqual(2);
      expect(cliches.every((entry) => entry.severity === "info" && entry.quoted)).toBe(true);
      expect(result.pass).toBe(true);
    });

    it("downgrades inline-code clichés to info", () => {
      const result = auditSocialPost({
        text: "The rule catches `game-changer` and `10x your productivity` in launch copy.",
        platform: "x",
      });
      const cliches = result.issues.filter((entry) => entry.ruleId === "ai-cliche");
      expect(cliches.length).toBeGreaterThanOrEqual(2);
      expect(cliches.every((entry) => entry.severity === "info" && entry.quoted)).toBe(true);
      expect(result.pass).toBe(true);
    });

    it("downgrades every cliché on a Markdown blockquote line to info", () => {
      const result = auditSocialPost({
        text: "> We are thrilled to announce our revolutionary game-changer.\n\nHere is the rewrite.",
        platform: "x",
      });
      const cliches = result.issues.filter((entry) => entry.ruleId === "ai-cliche");
      expect(cliches.length).toBeGreaterThanOrEqual(3);
      expect(cliches.every((entry) => entry.severity === "info" && entry.quoted)).toBe(true);
      expect(result.pass).toBe(true);
    });

    it("downgrades quoted, inline-code, and blockquote translationese to info", () => {
      const result = auditSocialPost({
        text: [
          "How the translationese rules work:",
          '- Paired connector: "not only ... but also"',
          "- Essay enumeration: `firstly`, `secondly`",
          "> Moreover, it catches “we sincerely hope” in launch copy.",
        ].join("\n"),
        platform: "devto",
      });
      const translationese = result.issues.filter((entry) =>
        entry.ruleId.startsWith("translationese."),
      );
      expect(translationese.length).toBeGreaterThanOrEqual(4);
      expect(
        translationese.every((entry) => entry.severity === "info" && entry.quoted === true),
      ).toBe(true);
      expect(result.issues.some((entry) => entry.severity !== "info")).toBe(false);
      expect(result.pass).toBe(true);
    });

    it("still warns on unquoted translationese in a mixed draft", () => {
      const result = auditSocialPost({
        text: `The linter catches "firstly" in a draft.\nFirstly, I shipped the notes-to-tickets tool yesterday.`,
        platform: "reddit",
      });
      const enumeration = result.issues.filter(
        (entry) => entry.ruleId === "translationese.enumeration",
      );
      expect(enumeration).toHaveLength(2);
      expect(enumeration.filter((entry) => entry.quoted === true)).toHaveLength(1);
      const unquoted = enumeration.filter((entry) => entry.quoted !== true);
      expect(unquoted).toHaveLength(1);
      expect(unquoted[0]?.severity).toBe("warning");
    });

    it("keeps every unquoted translationese rule active at its normal severity", () => {
      const result = auditSocialPost({
        text: "Firstly, not only did we ship it, but also it is fast. Moreover, we sincerely hope it helps. In conclusion, it is worth noting that we officially launched.",
        platform: "reddit",
      });
      const unquoted = result.issues.filter(
        (entry) => entry.ruleId.startsWith("translationese.") && entry.quoted !== true,
      );
      const ruleIds = new Set(unquoted.map((entry) => entry.ruleId));
      expect(ruleIds).toEqual(
        new Set([
          "translationese.enumeration",
          "translationese.paired-connector",
          "translationese.formal-connector",
          "translationese.sincere-hope",
          "translationese.conclusion",
          "translationese.worth-noting",
          "translationese.officially-launched",
        ]),
      );
      expect(unquoted.every((entry) => entry.severity === "warning")).toBe(true);
    });

    it("keeps quoted matches informational while unquoted matches still fail", () => {
      const result = auditSocialPost({
        text: `The linter catches "thrilled to announce" and \`game-changer\` before posting.\nOur launch copy still says: we are thrilled to announce this game-changer.`,
        platform: "x",
      });
      const quoted = result.issues.filter((entry) => entry.quoted === true);
      const unquotedCritical = result.issues.filter(
        (entry) => entry.ruleId === "ai-cliche" && entry.quoted !== true && entry.severity === "critical",
      );
      expect(quoted.length).toBeGreaterThanOrEqual(2);
      expect(unquotedCritical.length).toBeGreaterThanOrEqual(2);
      expect(result.pass).toBe(false);
    });
  });

  describe("score bands", () => {
    it("keeps a clean but generic draft in the 80–92 band", () => {
      const result = auditSocialPost({
        text: "We help teams communicate better. Our platform makes work easier for everyone. It is simple to use and fits the way you already work.",
        platform: "reddit",
      });
      expect(result.issues).toEqual([]);
      expect(result.pass).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(80);
      expect(result.score).toBeLessThanOrEqual(92);
    });

    it("reaches 95–100 for a dense, specific, issue-free draft", () => {
      const result = auditSocialPost({
        text: "I cut p95 latency from 480ms to 90ms on a 2,000-row Postgres table. The fix was one missing index in the jobs query. Before: 12 queries per page and 3 timeouts a day. After: 2 queries per page, 0 timeouts in 14 days.",
        platform: "hackernews",
      });
      expect(result.issues).toEqual([]);
      expect(result.pass).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(95);
      expect(result.score).toBeLessThanOrEqual(100);
    });

    it("still fails a draft with critical issues clearly", () => {
      const result = auditSocialPost({ text: BAD_X, platform: "x" });
      expect(result.pass).toBe(false);
      expect(result.score).toBeLessThan(60);
    });
  });

  describe("Show HN title rules", () => {
    it("passes a Show HN first line of exactly 80 characters", () => {
      const title = `Show HN: ${"a".repeat(80 - "Show HN: ".length)}`;
      expect(title).toHaveLength(80);
      const result = auditSocialPost({ text: title, platform: "hackernews" });
      expect(result.issues.some((entry) => entry.ruleId === "hn-show-title-length")).toBe(false);
    });

    it("warns at 81 characters with the shared rule id and a shorter rewrite", () => {
      const title = `Show HN: ${"a".repeat(81 - "Show HN: ".length)}`;
      expect(title).toHaveLength(81);
      const result = auditSocialPost({ text: title, platform: "hackernews" });
      const violation = result.issues.find((entry) => entry.ruleId === "hn-show-title-length");
      expect(violation?.severity).toBe("warning");
      expect(violation?.index).toBe(0);
      expect(violation?.suggestion).toContain("80");
    });

    it("escalates a grossly overlong Show HN title to critical", () => {
      const title = `Show HN: ${"a".repeat(140)}`;
      const result = auditSocialPost({ text: title, platform: "hackernews" });
      const violation = result.issues.find((entry) => entry.ruleId === "hn-show-title-length");
      expect(violation?.severity).toBe("critical");
      expect(result.pass).toBe(false);
    });

    it("flags marketing adjectives in a Show HN title", () => {
      const result = auditSocialPost({
        text: "Show HN: The best notes tool for teams",
        platform: "hackernews",
      });
      const violation = result.issues.find((entry) => entry.ruleId === "hn-show-title-hype");
      expect(violation?.severity).toBe("warning");
      expect(violation?.excerpt.toLowerCase()).toContain("best");
    });

    it("does not apply the Show HN title rules to a body that is not a Show HN", () => {
      const result = auditSocialPost({
        text: "Ask HN: the best way to review a launch post?",
        platform: "hackernews",
      });
      expect(result.issues.some((entry) => entry.ruleId.startsWith("hn-show-title"))).toBe(false);
    });
  });
});
