import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  getRuleAttribution,
  getRulebookInfo,
  hasRuleAttribution,
  listRuleIds,
  RULEBOOK_DOC_URL,
  RULEBOOK_REVIEWED_AT,
  RULEBOOK_VERSION,
} from "../src/data/rule-attribution.js";
import { AUDIT_RULE_IDS } from "../src/data/rules.js";
import { auditSocialPost } from "../src/tools/audit.js";
import { getPlatformPlaybook } from "../src/tools/playbook.js";
import { auditResultSchema, ruleAttributionSchema } from "../src/types.js";

const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

describe("rule attribution registry", () => {
  it("pins the rulebook version to the package release and a dated review", () => {
    expect(RULEBOOK_VERSION).toBe(packageJson.version);
    expect(RULEBOOK_REVIEWED_AT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getRulebookInfo()).toEqual({
      version: RULEBOOK_VERSION,
      reviewedAt: RULEBOOK_REVIEWED_AT,
      docUrl: RULEBOOK_DOC_URL,
    });
  });

  it("gives every registered rule a kind, public source, date, and version", () => {
    const ids = listRuleIds();
    expect(ids.length).toBeGreaterThan(40);
    for (const ruleId of ids) {
      const attribution = getRuleAttribution(ruleId);
      expect(ruleAttributionSchema.parse(attribution)).toEqual(attribution);
      expect(attribution.ruleId).toBe(ruleId);
      expect(attribution.checkedAt).toBe(RULEBOOK_REVIEWED_AT);
      expect(attribution.ruleVersion).toBe(RULEBOOK_VERSION);
      expect(attribution.sourceTitle.length).toBeGreaterThan(3);
      if (attribution.kind === "house-style") {
        expect(attribution.sourceUrl.startsWith(`${RULEBOOK_DOC_URL}#`)).toBe(true);
      }
    }
  });

  it("covers every rule id emitted by audit.ts", () => {
    const source = readFileSync(new URL("../src/tools/audit.ts", import.meta.url), "utf8");
    const dotted = [...source.matchAll(/"([a-z][a-z0-9-]*\.[a-z0-9.-]+)"/g)].map((m) => m[1]!);
    const emitted = new Set([
      ...dotted,
      "ai-cliche",
      ...Object.values(AUDIT_RULE_IDS),
    ]);
    for (const ruleId of emitted) {
      expect(hasRuleAttribution(ruleId), `missing attribution for ${ruleId}`).toBe(true);
    }
  });

  it("refuses an unknown rule id instead of returning an empty source", () => {
    expect(hasRuleAttribution("not-a-rule")).toBe(false);
    expect(() => getRuleAttribution("not-a-rule")).toThrow(/Missing rule attribution/);
  });
});

describe("audit_social_post attribution output", () => {
  it("marks platform rules with the platform's published guideline", () => {
    const result = auditSocialPost({
      text: "Show HN: A launch checker. Join the waitlist and sign up to try it.",
      platform: "hackernews",
    });
    const wall = result.issues.find((entry) => entry.ruleId === "hackernews.signup-wall");
    expect(wall?.attribution).toMatchObject({
      ruleId: "hackernews.signup-wall",
      kind: "platform-requirement",
      sourceTitle: "Show HN guidelines",
      sourceUrl: "https://news.ycombinator.com/showhn.html",
      checkedAt: RULEBOOK_REVIEWED_AT,
      ruleVersion: RULEBOOK_VERSION,
    });
    expect(auditResultSchema.parse(result)).toEqual(result);
  });

  it("marks editorial rules as house style and links the rulebook section", () => {
    const result = auditSocialPost({
      text: "Thrilled to announce our notes-to-tickets tool. Not only is it fast but also it is cheap.",
      platform: "reddit",
    });
    const cliche = result.issues.find((entry) => entry.ruleId === "ai-cliche");
    expect(cliche?.attribution.kind).toBe("house-style");
    expect(cliche?.attribution.sourceUrl).toBe(
      `${RULEBOOK_DOC_URL}#house-style-ai-cliches`,
    );

    const translationese = result.issues.find((entry) =>
      entry.ruleId.startsWith("translationese."),
    );
    expect(translationese?.attribution.kind).toBe("house-style");
    expect(translationese?.attribution.sourceUrl).toBe(
      `${RULEBOOK_DOC_URL}#house-style-translationese`,
    );
  });

  it("cites the audited platform for shared rules with platform-specific sources", () => {
    const reddit = auditSocialPost({
      text: "Please upvote this post about my notes app.",
      platform: "reddit",
    });
    const redditAsk = reddit.issues.find((entry) => entry.ruleId === "platform.upvote-ask");
    expect(redditAsk?.attribution.kind).toBe("platform-requirement");
    expect(redditAsk?.attribution.sourceUrl).toBe("https://redditinc.com/policies/reddit-rules");

    const hn = auditSocialPost({
      text: "Please upvote this notes tool.",
      platform: "hackernews",
    });
    const hnAsk = hn.issues.find((entry) => entry.ruleId === "platform.upvote-ask");
    expect(hnAsk?.attribution.sourceUrl).toBe(
      "https://news.ycombinator.com/newsguidelines.html",
    );

    const x = auditSocialPost({
      text: "comment YES if you want this notes app",
      platform: "x",
    });
    const xBait = x.issues.find((entry) => entry.ruleId === "platform.engagement-bait");
    expect(xBait?.attribution.kind).toBe("platform-requirement");
    expect(xBait?.attribution.sourceUrl).toBe(
      "https://help.x.com/en/rules-and-policies/x-rules",
    );
  });

  it("attaches attribution to Dev.to disclosure and empty-content issues too", () => {
    const devto = auditSocialPost({
      text: "Check my affiliate link for this notes tool.",
      platform: "devto",
    });
    const affiliate = devto.issues.find((entry) => entry.ruleId === "devto.undisclosed-affiliate");
    expect(affiliate?.attribution.kind).toBe("platform-requirement");
    expect(affiliate?.attribution.sourceUrl).toBe("https://dev.to/terms");

    const empty = auditSocialPost({ text: "!!!???", platform: "reddit" });
    expect(empty.issues[0]?.ruleId).toBe("content.empty");
    expect(empty.issues[0]?.attribution.kind).toBe("house-style");
    expect(empty.rulebook).toEqual(getRulebookInfo());
    expect(auditResultSchema.parse(empty)).toEqual(empty);
  });

  it("returns the rulebook info even when a draft is clean", () => {
    const clean = `I kept losing about an hour a day turning messy meeting notes into tickets, so I built a small tool that does that one thing.

It is free while I figure out whether this is a me problem or a real one. The first version tried to summarize everything and was useless.

Curious how other people handle the notes-to-tickets gap.`;
    const result = auditSocialPost({ text: clean, platform: "reddit" });
    expect(result.issues).toEqual([]);
    expect(result.pass).toBe(true);
    expect(result.rulebook).toEqual({
      version: RULEBOOK_VERSION,
      reviewedAt: RULEBOOK_REVIEWED_AT,
      docUrl: RULEBOOK_DOC_URL,
    });
    expect(auditResultSchema.parse(result)).toEqual(result);
  });
});

describe("get_platform_playbook attribution", () => {
  it("carries the same attribution on shared rule constraints", () => {
    const hn = getPlatformPlaybook({ platform: "hackernews", postType: "launch" });
    const length = hn.ruleConstraints.find(
      (constraint) => constraint.ruleId === AUDIT_RULE_IDS.hnShowTitleLength,
    );
    expect(length?.attribution).toMatchObject({
      ruleId: AUDIT_RULE_IDS.hnShowTitleLength,
      kind: "house-style",
      sourceUrl: `${RULEBOOK_DOC_URL}#house-style-working-thresholds`,
      checkedAt: RULEBOOK_REVIEWED_AT,
      ruleVersion: RULEBOOK_VERSION,
    });
    const hype = hn.ruleConstraints.find(
      (constraint) => constraint.ruleId === AUDIT_RULE_IDS.hnShowTitleHype,
    );
    expect(hype?.attribution).toMatchObject({
      ruleId: AUDIT_RULE_IDS.hnShowTitleHype,
      kind: "house-style",
      sourceUrl: `${RULEBOOK_DOC_URL}#house-style-tone-and-formatting`,
    });
  });
});
