import type { PlatformId, RuleAttribution, RuleKind } from "../types.js";

/**
 * Per-rule attribution for `audit_social_post` and `get_platform_playbook`.
 *
 * Every rule id resolves to whether it restates a published platform requirement or is a
 * TransCreate house-style rule, the public source that justifies it, the date that source was
 * last checked, and the rulebook version that ships it. Keep this registry in step with
 * `audit.ts`; `tests/attribution.test.ts` fails when an emitted rule id has no entry.
 */

export const RULEBOOK_VERSION = "0.2.4";
export const RULEBOOK_REVIEWED_AT = "2026-12-19";
export const RULEBOOK_DOC_URL =
  "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md";

interface Source {
  sourceTitle: string;
  sourceUrl: string;
}

interface RuleEntry {
  kind: RuleKind;
  source: Source;
  /** Published source per platform when a shared rule is grounded in different documents. */
  byPlatform?: Partial<Record<PlatformId, Source>>;
}

const HOUSE_AI_CLICHES: Source = {
  sourceTitle: "TransCreate rulebook: AI cliches",
  sourceUrl: `${RULEBOOK_DOC_URL}#house-style-ai-cliches`,
};
const HOUSE_TRANSLATIONESE: Source = {
  sourceTitle: "TransCreate rulebook: translationese",
  sourceUrl: `${RULEBOOK_DOC_URL}#house-style-translationese`,
};
const HOUSE_TONE: Source = {
  sourceTitle: "TransCreate rulebook: tone and formatting",
  sourceUrl: `${RULEBOOK_DOC_URL}#house-style-tone-and-formatting`,
};
const HOUSE_THRESHOLDS: Source = {
  sourceTitle: "TransCreate rulebook: working thresholds",
  sourceUrl: `${RULEBOOK_DOC_URL}#house-style-working-thresholds`,
};

const HN_GUIDELINES: Source = {
  sourceTitle: "Hacker News guidelines",
  sourceUrl: "https://news.ycombinator.com/newsguidelines.html",
};
const SHOW_HN_GUIDELINES: Source = {
  sourceTitle: "Show HN guidelines",
  sourceUrl: "https://news.ycombinator.com/showhn.html",
};
const REDDIT_RULES: Source = {
  sourceTitle: "Reddit Rules",
  sourceUrl: "https://redditinc.com/policies/reddit-rules",
};
const REDDIT_CONTENT_POLICY: Source = {
  sourceTitle: "Reddit Content Policy",
  sourceUrl: "https://redditinc.com/policies/content-policy",
};
const X_RULES: Source = {
  sourceTitle: "The X Rules",
  sourceUrl: "https://help.x.com/en/rules-and-policies/x-rules",
};
const PRODUCT_HUNT_GUIDELINES: Source = {
  sourceTitle: "Product Hunt Community Guidelines",
  sourceUrl: "https://help.producthunt.com/en/articles/3615694-community-guidelines",
};
const DEV_TERMS: Source = {
  sourceTitle: "DEV Terms of Use",
  sourceUrl: "https://dev.to/terms",
};

const HOUSE = (source: Source): RuleEntry => ({ kind: "house-style", source });
const PLATFORM = (source: Source, byPlatform?: Partial<Record<PlatformId, Source>>): RuleEntry => ({
  kind: "platform-requirement",
  source,
  ...(byPlatform ? { byPlatform } : {}),
});

const TRANSLATIONESE_RULE_IDS = [
  "translationese.agentless-passive",
  "translationese.as-we-know",
  "translationese.closed-loop",
  "translationese.conclusion",
  "translationese.cost-efficiency",
  "translationese.effort-framing",
  "translationese.enumeration",
  "translationese.era",
  "translationese.etc",
  "translationese.fast-paced-world",
  "translationese.formal-connector",
  "translationese.hand-pair",
  "translationese.help-you-improve",
  "translationese.memo-phrase",
  "translationese.officially-launched",
  "translationese.paired-connector",
  "translationese.sincere-hope",
  "translationese.thesis-statement",
  "translationese.vague-superlative",
  "translationese.worth-noting",
] as const;

const HOUSE_STYLE_RULES: Readonly<Record<string, Source>> = {
  "content.empty": HOUSE_TONE,
  "ai-cliche": HOUSE_AI_CLICHES,
  "style.passive-voice": HOUSE_TONE,
  "style.adjective-stacking": HOUSE_TONE,
  "platform.all-caps": HOUSE_TONE,
  "platform.rocket-emoji": HOUSE_TONE,
  "platform.emoji-density": HOUSE_TONE,
  "hn-show-title-hype": HOUSE_TONE,
  "producthunt.ai-wrapper": HOUSE_TONE,
  "devto.clickbait": HOUSE_TONE,
  "devto.follow-ask": HOUSE_TONE,
  "platform.length": HOUSE_THRESHOLDS,
  "platform.link-density": HOUSE_THRESHOLDS,
  "platform.link-first": HOUSE_THRESHOLDS,
  "platform.salesy-ratio": HOUSE_THRESHOLDS,
  "platform.hashtag-spam": HOUSE_THRESHOLDS,
  "x.hashtag-wall": HOUSE_THRESHOLDS,
  "x.link-in-hook": HOUSE_THRESHOLDS,
  "hn-show-title-length": HOUSE_THRESHOLDS,
  ...Object.fromEntries(TRANSLATIONESE_RULE_IDS.map((id) => [id, HOUSE_TRANSLATIONESE])),
};

const PLATFORM_REQUIREMENT_RULES: Readonly<Record<string, RuleEntry>> = {
  // A shared rule across platforms: cite the document that applies to the audited platform.
  "platform.upvote-ask": PLATFORM(HN_GUIDELINES, {
    reddit: REDDIT_RULES,
    x: X_RULES,
    producthunt: PRODUCT_HUNT_GUIDELINES,
    devto: DEV_TERMS,
  }),
  "platform.engagement-bait": PLATFORM(X_RULES, {
    reddit: REDDIT_RULES,
    hackernews: HN_GUIDELINES,
    producthunt: PRODUCT_HUNT_GUIDELINES,
    devto: DEV_TERMS,
  }),
  "reddit.affiliation": PLATFORM(REDDIT_RULES),
  "reddit.affiliate": PLATFORM(REDDIT_CONTENT_POLICY),
  "x.mass-tagging": PLATFORM(X_RULES),
  "hackernews.show-hn-format": PLATFORM(SHOW_HN_GUIDELINES),
  "hackernews.show-hn-position": PLATFORM(SHOW_HN_GUIDELINES),
  "hackernews.self-promo": PLATFORM(HN_GUIDELINES),
  "hackernews.signup-wall": PLATFORM(SHOW_HN_GUIDELINES),
  "producthunt.vote-pod": PLATFORM(PRODUCT_HUNT_GUIDELINES),
  "devto.undisclosed-affiliate": PLATFORM(DEV_TERMS),
};

const ENTRIES: Readonly<Record<string, RuleEntry>> = {
  ...Object.fromEntries(Object.entries(HOUSE_STYLE_RULES).map(([id, source]) => [id, HOUSE(source)])),
  ...PLATFORM_REQUIREMENT_RULES,
};

export function hasRuleAttribution(ruleId: string): boolean {
  return Object.hasOwn(ENTRIES, ruleId);
}

/** Attach version and checked date to one rule's source; throw on an unregistered rule id. */
export function getRuleAttribution(ruleId: string, platform?: PlatformId): RuleAttribution {
  const entry = ENTRIES[ruleId];
  if (!entry) {
    throw new Error(
      `Missing rule attribution for "${ruleId}". Add it in packages/mcp-server/src/data/rule-attribution.ts.`,
    );
  }
  const source = (platform ? entry.byPlatform?.[platform] : undefined) ?? entry.source;
  return {
    ruleId,
    kind: entry.kind,
    sourceTitle: source.sourceTitle,
    sourceUrl: source.sourceUrl,
    checkedAt: RULEBOOK_REVIEWED_AT,
    ruleVersion: RULEBOOK_VERSION,
  };
}

/** All registered rule ids, sorted, for docs and tests. */
export function listRuleIds(): string[] {
  return Object.keys(ENTRIES).sort();
}

export function getRulebookInfo(): {
  version: string;
  reviewedAt: string;
  docUrl: string;
} {
  return {
    version: RULEBOOK_VERSION,
    reviewedAt: RULEBOOK_REVIEWED_AT,
    docUrl: RULEBOOK_DOC_URL,
  };
}
