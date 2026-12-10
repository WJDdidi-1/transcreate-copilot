/**
 * Shared audit rule ids and their single source of truth.
 *
 * `audit_social_post` reports these ids on an issue, and `get_platform_playbook`
 * repeats them on the matching constraint entry, so an agent can move from a
 * playbook rule to the audit failure without guessing a string.
 */
export const AUDIT_RULE_IDS = {
  hnShowTitleLength: "hn-show-title-length",
  hnShowTitleHype: "hn-show-title-hype",
} as const;

export type SharedAuditRuleId = (typeof AUDIT_RULE_IDS)[keyof typeof AUDIT_RULE_IDS];

/** HN's practical working limit for the whole `Show HN: …` title line. */
export const HN_SHOW_TITLE_MAX_LENGTH = 80;

/** A title this far past the limit is treated as critical, not merely a warning. */
export const HN_SHOW_TITLE_CRITICAL_OVERFLOW = 40;

/**
 * Marketing adjectives that a Show HN title must not use. Built once so the audit
 * and the playbook constraint cannot drift apart.
 */
export const HN_SHOW_TITLE_HYPE_PATTERN = new RegExp(
  [
    "\\b(?:revolutionary|revolutionize|game[- ]chang(?:er|ing)|best[- ]in[- ]class|world[- ]class|world changing|cutting[- ]edge|state[- ]of[- ]the[- ]art|unparalleled|transformative|disruptive|ultimate|amazing|insane|incredible|supercharge|number one)\\b",
    "#1\\b",
    "\\bbest\\b",
  ].join("|"),
  "giu",
);

export const HN_SHOW_TITLE_LENGTH_CONSTRAINT =
  "Show HN title: `Show HN: <name> – <one plain sentence>`. The whole first line, including the `Show HN:` prefix, is 80 characters maximum.";

export const HN_SHOW_TITLE_HYPE_CONSTRAINT =
  "No marketing adjectives in a Show HN title: revolutionary, game-changing, best, ultimate, amazing, insane, world-class, and the like.";
