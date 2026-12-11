import { getPlatformById } from "@transcreate/core";
import type { AuditInput, AuditIssue, AuditResult, PlatformId } from "../types.js";
import { auditInputSchema } from "../types.js";
import {
  ALL_AUDIT_PHRASES,
  severityForCliche,
  suggestionForCliche,
} from "../data/cliches.js";
import {
  clamp,
  compareIssues,
  countMatches,
  dedupeOverlaps,
  excerptAt,
  findAll,
  findAllLiteral,
  hasReadableContent,
  isNegatedInClause,
  percent,
  sentenceCount,
  wordCount,
} from "../lib/text.js";
import {
  AUDIT_RULE_IDS,
  HN_SHOW_TITLE_CRITICAL_OVERFLOW,
  HN_SHOW_TITLE_HYPE_PATTERN,
  HN_SHOW_TITLE_MAX_LENGTH,
} from "../data/rules.js";

/** A draft passes only when it has no critical issue and reaches this score. */
export const PASS_SCORE = 60;

interface PlatformAuditConfig {
  maxLength: number;
  maxLinks: number;
  linkDensityPer100Words: number;
  salesyWarningAt: number;
  salesyCriticalAt: number;
  hashtagWarningAt: number;
  hashtagCriticalAt: number;
  emojiWarningAt: number;
  emojiCriticalAt: number;
}

const AUDIT_CONFIG: Record<PlatformId, PlatformAuditConfig> = {
  reddit: {
    maxLength: 40_000,
    maxLinks: 2,
    linkDensityPer100Words: 1.5,
    salesyWarningAt: 1,
    salesyCriticalAt: 3,
    hashtagWarningAt: 2,
    hashtagCriticalAt: 4,
    emojiWarningAt: 4,
    emojiCriticalAt: 8,
  },
  x: {
    maxLength: 25_000,
    maxLinks: 2,
    linkDensityPer100Words: 2,
    salesyWarningAt: 2,
    salesyCriticalAt: 4,
    hashtagWarningAt: 2,
    hashtagCriticalAt: 4,
    emojiWarningAt: 4,
    emojiCriticalAt: 8,
  },
  hackernews: {
    maxLength: 10_000,
    maxLinks: 2,
    linkDensityPer100Words: 1,
    salesyWarningAt: 1,
    salesyCriticalAt: 2,
    hashtagWarningAt: 1,
    hashtagCriticalAt: 3,
    emojiWarningAt: 1,
    emojiCriticalAt: 3,
  },
  producthunt: {
    maxLength: 5_000,
    maxLinks: 3,
    linkDensityPer100Words: 3,
    salesyWarningAt: 3,
    salesyCriticalAt: 6,
    hashtagWarningAt: 3,
    hashtagCriticalAt: 5,
    emojiWarningAt: 6,
    emojiCriticalAt: 10,
  },
  devto: {
    maxLength: 100_000,
    maxLinks: 5,
    linkDensityPer100Words: 3,
    salesyWarningAt: 2,
    salesyCriticalAt: 5,
    hashtagWarningAt: 3,
    hashtagCriticalAt: 5,
    emojiWarningAt: 6,
    emojiCriticalAt: 10,
  },
};

interface SentenceRule {
  ruleId: string;
  pattern: RegExp;
  severity: AuditIssue["severity"];
  message: string;
  suggestion: string;
}

const TRANSLATIONESE_RULES: readonly SentenceRule[] = [
  {
    ruleId: "translationese.paired-connector",
    pattern: /\bnot only\b[\s\S]{0,180}?\bbut also\b/giu,
    severity: "warning",
    message:
      "“Not only … but also …” is a default Chinese-English connector and reads like a translated thesis.",
    suggestion: "Split it into two sentences, or lead with the stronger half.",
  },
  {
    ruleId: "translationese.enumeration",
    pattern: /\b(?:firstly|secondly|thirdly|lastly)\b/giu,
    severity: "warning",
    message: "Essay-style enumeration is too formal for a social post.",
    suggestion: "Drop the labels and let the order do the work, or use plain “first / then / finally”.",
  },
  {
    ruleId: "translationese.formal-connector",
    pattern: /\b(?:moreover|furthermore|additionally)\b/giu,
    severity: "warning",
    message: "Formal connector; it makes a short post sound like a report.",
    suggestion: "Start the next sentence directly.",
  },
  {
    ruleId: "translationese.conclusion",
    pattern: /\b(?:in conclusion|to sum up|all in all)\b/giu,
    severity: "warning",
    message: "A conclusion frame where the community expects a specific ending.",
    suggestion: "End with a concrete question or the next step instead of a summary.",
  },
  {
    ruleId: "translationese.fast-paced-world",
    pattern: /\bin today'?s (?:fast-paced|ever-changing|digital) world\b/giu,
    severity: "critical",
    message: "“In today's … world” is a translationese opener and an AI cliché.",
    suggestion: "Delete it and start with the present, concrete situation.",
  },
  {
    ruleId: "translationese.era",
    pattern: /\bin the (?:current|modern) era\b|\bwith the (?:rapid )?development of\b/giu,
    severity: "warning",
    message: "Era framing delays the point and reads as translated.",
    suggestion: "Name the actual technology, event, or change.",
  },
  {
    ruleId: "translationese.worth-noting",
    pattern: /\bit (?:is|should be) worth noting\b/giu,
    severity: "warning",
    message: "“It is worth noting” is filler; the point should stand on its own.",
    suggestion: "Make the point directly.",
  },
  {
    ruleId: "translationese.sincere-hope",
    pattern: /\bwe sincerely (?:hope|believe)\b|\bwe are committed to\b/giu,
    severity: "warning",
    message: "Corporate sincerity formula; it adds no information.",
    suggestion: "State the commitment as an action the reader can verify.",
  },
  {
    ruleId: "translationese.effort-framing",
    pattern:
      /\bplay(?:s|ed)? an important role\b|\bmake (?:great|every) efforts?\b|\bunremitting efforts?\b/giu,
    severity: "warning",
    message: "Effort framing (“unremitting efforts”, “played an important role”) is a Chinese-English habit.",
    suggestion: "Show the work or the result; do not describe how hard the team tried.",
  },
  {
    ruleId: "translationese.officially-launched",
    pattern: /\bofficially (?:launched|released|live|online)\b|\bfinally launched\b/giu,
    severity: "warning",
    message: "Launch-announcement framing where natives lead with the problem or result.",
    suggestion: "Open with the problem, the result, or what the reader can do now.",
  },
  {
    ruleId: "translationese.as-we-know",
    pattern: /\bas we all know\b/giu,
    severity: "warning",
    message: "“As we all know” presumes consensus and sounds like a translated essay.",
    suggestion: "State the claim and let the reader decide whether it is obvious.",
  },
  {
    ruleId: "translationese.hand-pair",
    pattern: /\bon the one hand\b[\s\S]{0,180}?\bon the other hand\b/giu,
    severity: "warning",
    message: "The two-handed construction is over-formal for social writing.",
    suggestion: "Give the trade-off in one sentence, or pick a side.",
  },
  {
    ruleId: "translationese.memo-phrase",
    pattern: /\bin order to\b|\bdue to the fact that\b|\bat this point in time\b/giu,
    severity: "info",
    message: "Memo phrasing where a shorter word works.",
    suggestion: "Use “to”, “because”, or “now”.",
  },
  {
    ruleId: "translationese.thesis-statement",
    pattern: /\b(?:i|we) think (?:that )?it (?:will|is) not\b/giu,
    severity: "warning",
    message: "A translated thesis statement (“I think it will not, because…”) instead of a direct stance.",
    suggestion: "Take the stance directly: “It won't, because…”.",
  },
  {
    ruleId: "translationese.help-you-improve",
    pattern:
      /\bhelp(?:s|ing)? (?:you|users|teams) (?:to )?(?:improve|increase|boost|elevate|achieve)\b/giu,
    severity: "warning",
    message: "“Help you improve / boost / achieve” is benefit-speak without a concrete action.",
    suggestion: "Say what the user can now do, and name the step that got faster.",
  },
  {
    ruleId: "translationese.closed-loop",
    pattern: /\b(?:closed[- ]loop|business loop|ecological loop)\b/giu,
    severity: "warning",
    message: "“Closed loop” is a literal rendering of 闭环 and means little in English.",
    suggestion: "Describe the actual workflow step that now exists.",
  },
  {
    ruleId: "translationese.cost-efficiency",
    pattern: /\b(?:reduce costs? and increase efficiency|cost reduction and efficiency)\b/giu,
    severity: "warning",
    message: "“Reduce costs and increase efficiency” is a Chinese business cliché (降本增效).",
    suggestion: "Name the cost, the baseline, and the measured change.",
  },
  {
    ruleId: "translationese.vague-superlative",
    pattern: /\bone of the (?:most|best)\b/giu,
    severity: "info",
    message: "A vague superlative; it invites “compared to what?”.",
    suggestion: "Name the comparison or cut the claim.",
  },
  {
    ruleId: "translationese.etc",
    pattern: /\b(?:etc\.?|and so on)\b/giu,
    severity: "info",
    message: "“etc.” weakens a specific list; readers cannot tell what is included.",
    suggestion: "Give the two or three items that matter and stop.",
  },
  {
    ruleId: "translationese.agentless-passive",
    pattern: /\bit (?:is|was) (?:widely )?(?:believed|known|said|reported|expected)\b/giu,
    severity: "warning",
    message: "Agentless passive hides who believes or reported the claim.",
    suggestion: "Name the actor, or state the evidence directly.",
  },
];

const MARKETING_ADJECTIVES =
  /\b(?:simple|powerful|intuitive|beautiful|modern|robust|seamless|effortless|innovative|revolutionary|cutting-edge|world-class|best-in-class|state-of-the-art|game-changing|transformative|advanced|smart|next-generation|blazing|lightning|magical|delightful|turnkey|unparalleled|premium|ultimate)\b/giu;

const SALESY_TERMS =
  /\b(?:buy|purchase|sale|discount|deal|offer|limited[- ]time|act now|sign ?up|subscribe|free trial|pricing|premium plan|upgrade now|promo|coupon|referral|dm me|link in bio|book a demo|waitlist|early access|exclusive|launch price|money[- ]back)\b/giu;

const LINK_PATTERN = /https?:\/\/[^\s)>\]]+|\bwww\.[^\s)>\]]+/giu;

const HASHTAG_PATTERN = /#[\p{L}\p{N}_]+/gu;

const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu;

const ALL_CAPS_PATTERN = /\b[A-Z]{4,}\b/g;

const UPVOTE_ASK =
  /\b(?:upvote (?:this|me|us)|give (?:me|us) (?:an? )?upvote|ask(?:ing)? for upvotes?|vote for (?:me|us)|vote pod)\b/giu;

const ENGAGEMENT_BAIT =
  /\b(?:comment (?:yes|below)|follow for more|retweet if|repost if|like if|agree\?|drop a comment|link in bio|dm me|check out my|support my)\b/giu;

const HN_SIGNUP_WALL =
  /\b(?:sign ?up|signup|waitlist|wait list|request access|book a demo|request a demo|demo request|create an account|account|join the beta|email gate)\b/giu;

const AFFILIATE_PATTERN = /\b(?:affiliate|sponsored|referral code|paid partnership)\b/giu;

function issue(
  ruleId: string,
  severity: AuditIssue["severity"],
  message: string,
  excerpt: string,
  index: number,
  suggestion: string,
  quoted = false,
): AuditIssue {
  return quoted
    ? { ruleId, severity, message, excerpt, index, suggestion, quoted: true }
    : { ruleId, severity, message, excerpt, index, suggestion };
}

function overlaps(
  match: { index: number; value: string },
  claimed: readonly { index: number; length: number }[],
): boolean {
  const start = match.index;
  const end = match.index + match.value.length;
  return claimed.some((range) => start < range.index + range.length && range.index < end);
}

interface IllustrativeRange {
  start: number;
  end: number;
}

/**
 * Spans that quote or illustrate language instead of using it: straight and curly
 * double-quoted text, inline code, and Markdown blockquote lines. A draft that says
 * “this tool catches ‘thrilled to announce’” must not be treated as a launch post.
 */
function findIllustrativeRanges(text: string): IllustrativeRange[] {
  const ranges: IllustrativeRange[] = [];
  const add = (start: number, end: number): void => {
    if (end > start) {
      ranges.push({ start, end });
    }
  };

  for (const match of findAll(text, /"[^"\n]{1,400}"/gu)) {
    add(match.index, match.index + match.value.length);
  }
  for (const match of findAll(text, /“[^”\n]{1,400}”/gu)) {
    add(match.index, match.index + match.value.length);
  }
  for (const match of findAll(text, /`[^`\n]{1,400}`/gu)) {
    add(match.index, match.index + match.value.length);
  }

  let offset = 0;
  for (const line of text.split("\n")) {
    if (/^[ \t]*>/u.test(line)) {
      add(offset, offset + line.length);
    }
    offset += line.length + 1;
  }
  return ranges;
}

function isIllustrative(
  match: { index: number; length: number },
  ranges: readonly IllustrativeRange[],
): boolean {
  const start = match.index;
  const end = match.index + match.length;
  return ranges.some((range) => start < range.end && range.start < end);
}

/**
 * Deterministic social-post audit. The host agent supplies the model; this function only
 * applies text rules, platform limits, and the shared blacklist.
 */
export function auditSocialPost(input: AuditInput): AuditResult {
  const parsed = auditInputSchema.parse(input);
  const platform = getPlatformById(parsed.platform);
  const config = AUDIT_CONFIG[parsed.platform];
  const text = parsed.text;
  const words = wordCount(text);
  const issues: AuditIssue[] = [];

  if (!hasReadableContent(text)) {
    return {
      score: 0,
      pass: false,
      issues: [
        issue(
          "content.empty",
          "critical",
          "The text contains no letters or numbers, so there is nothing to audit or publish.",
          excerptAt(text, 0, Math.min(text.length, 40)),
          0,
          "Paste the actual draft. If the post is only an image or a link, add the sentence that explains it.",
        ),
      ],
      summary: `${platform.name}: 0/100, fail. 1 critical issue: the draft has no readable text. Pass requires no critical issues and a score of at least ${PASS_SCORE}.`,
    };
  }

  if (text.length > config.maxLength) {
    issues.push(
      issue(
        "platform.length",
        "critical",
        `This draft is ${text.length.toLocaleString("en-US")} characters, above the ${config.maxLength.toLocaleString("en-US")} character working limit for ${platform.name}.`,
        excerptAt(text, config.maxLength, 40),
        config.maxLength,
        "Cut the post to the part a reader will actually finish, or split it into a thread/article.",
      ),
    );
  }

  // 1. AI / marketing clichés, reusing the core blacklist and extending it. Matches inside
  // a quoted, inline-code, or blockquote span are illustrative: report them as info only.
  const illustrativeRanges = findIllustrativeRanges(text);
  const rawClicheHits = ALL_AUDIT_PHRASES.flatMap((phrase) =>
    findAllLiteral(text, phrase).map((match) => ({
      index: match.index,
      length: match.value.length,
      phrase,
    })),
  );
  const clicheHits = dedupeOverlaps(rawClicheHits);
  const claimedRanges: { index: number; length: number }[] = [];
  for (const hit of clicheHits) {
    claimedRanges.push({ index: hit.index, length: hit.length });
    const quoted = isIllustrative(hit, illustrativeRanges);
    issues.push(
      issue(
        "ai-cliche",
        quoted ? "info" : severityForCliche(hit.phrase),
        quoted
          ? `Quoted or illustrative example of an AI/marketing cliché: “${hit.phrase}”. Reported as info; it does not cost score.`
          : `AI/marketing cliché: “${hit.phrase}”.`,
        excerptAt(text, hit.index, hit.length),
        hit.index,
        suggestionForCliche(hit.phrase),
        quoted,
      ),
    );
  }

  // 2. Translationese and over-formal sentence patterns.
  for (const rule of TRANSLATIONESE_RULES) {
    for (const match of findAll(text, rule.pattern)) {
      if (overlaps(match, claimedRanges)) {
        continue;
      }
      issues.push(
        issue(
          rule.ruleId,
          rule.severity,
          rule.message,
          excerptAt(text, match.index, match.value.length),
          match.index,
          rule.suggestion,
        ),
      );
      claimedRanges.push({ index: match.index, length: match.value.length });
    }
  }

  // Excessive passive voice: measured, not pattern-spammed.
  const passiveMatches = findAll(
    text,
    /\b(?:am|is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?(\w+(?:ed|en))\b/giu,
  ).filter(
    (match) =>
      !/^(?:excited|interested|tired|worried|based|limited|related|involved|located|married|talented|experienced)$/i.test(
        match.group,
      ),
  );
  const sentences = sentenceCount(text);
  if (passiveMatches.length >= 4 && percent(passiveMatches.length, sentences) > 0.3) {
    const first = passiveMatches[0]!;
    issues.push(
      issue(
        "style.passive-voice",
        "warning",
        `Passive constructions dominate the draft (${passiveMatches.length} passive clauses across ${sentences} sentences).`,
        excerptAt(text, first.index, first.value.length),
        first.index,
        "Name the actor and use an active verb. One passive sentence is fine; a pattern of them sounds translated.",
      ),
    );
  }

  // Adjective stacking: three or more marketing adjectives in one sentence.
  const sentenceParts = text.split(/(?<=[.!?。！？])\s+|\n+/u).filter((part) => part.trim());
  let sentenceCursor = 0;
  for (const sentence of sentenceParts) {
    const matches = findAll(sentence, MARKETING_ADJECTIVES);
    if (matches.length < 3) {
      continue;
    }
    const found = text.indexOf(sentence, sentenceCursor);
    const absoluteIndex = found >= 0 ? found : sentenceCursor;
    sentenceCursor = absoluteIndex + sentence.length;
    const first = matches[0]!;
    issues.push(
      issue(
        "style.adjective-stacking",
        "warning",
        `Adjective stacking: ${matches.length} marketing adjectives in one sentence.`,
        excerptAt(text, absoluteIndex + first.index, sentence.length),
        absoluteIndex + first.index,
        "Keep one adjective that carries information and replace the others with facts.",
      ),
    );
    break;
  }

  // 3. Platform hard-sell red lines.
  const links = findAll(text, LINK_PATTERN);
  const linkCount = links.length;
  if (linkCount > config.maxLinks) {
    issues.push(
      issue(
        "platform.link-density",
        linkCount >= config.maxLinks + 2 ? "critical" : "warning",
        `${linkCount} links in a draft where ${platform.name} tolerates about ${config.maxLinks}.`,
        excerptAt(text, links[config.maxLinks]!.index, links[config.maxLinks]!.value.length),
        links[config.maxLinks]!.index,
        "Move secondary links to a reply or a comment, and keep only the link the reader needs.",
      ),
    );
  }
  if (words > 0) {
    const density = (linkCount / words) * 100;
    if (density > config.linkDensityPer100Words) {
      issues.push(
        issue(
          "platform.link-density",
          "warning",
          `Link density is ${density.toFixed(1)} per 100 words, above the ${config.linkDensityPer100Words} guideline for ${platform.name}.`,
          excerptAt(text, links[0]?.index ?? 0, links[0]?.value.length ?? 0),
          links[0]?.index ?? 0,
          "Earn the click with the post, then put one link at the end.",
        ),
      );
    }
    if (linkCount >= 1 && words < 120 && (parsed.platform === "reddit" || parsed.platform === "hackernews")) {
      issues.push(
        issue(
          "platform.link-first",
          linkCount >= 2 ? "critical" : "warning",
          "A short post that leads with a link reads as a drive-by promotion.",
          excerptAt(text, links[0]!.index, links[0]!.value.length),
          links[0]!.index,
          "Explain the problem and the result first. The reader should want the link before seeing it.",
        ),
      );
    }
  }

  const salesy = findAll(text, SALESY_TERMS).filter(
    (match) => !isNegatedInClause(text, match.index),
  );
  if (salesy.length >= config.salesyCriticalAt) {
    issues.push(
      issue(
        "platform.salesy-ratio",
        "critical",
        `${salesy.length} sales-pressure phrases: the post reads as an ad to ${platform.name}.`,
        excerptAt(text, salesy[0]!.index, salesy[0]!.value.length),
        salesy[0]!.index,
        "Remove the offer language. State the price plainly once, then return to the problem and the evidence.",
      ),
    );
  } else if (salesy.length >= config.salesyWarningAt) {
    issues.push(
      issue(
        "platform.salesy-ratio",
        "warning",
        `${salesy.length} sales-pressure phrase${salesy.length === 1 ? "" : "s"} in a community post.`,
        excerptAt(text, salesy[0]!.index, salesy[0]!.value.length),
        salesy[0]!.index,
        "Keep one plain mention of price or availability and cut the rest of the offer language.",
      ),
    );
  }

  const hashtags = findAll(text, HASHTAG_PATTERN);
  if (hashtags.length >= config.hashtagCriticalAt) {
    issues.push(
      issue(
        "platform.hashtag-spam",
        "critical",
        `${hashtags.length} hashtags; ${platform.name} treats a hashtag wall as spam.`,
        excerptAt(text, hashtags[0]!.index, hashtags[0]!.value.length),
        hashtags[0]!.index,
        "Use zero to two hashtags that are native to the topic, or none at all.",
      ),
    );
  } else if (hashtags.length > config.hashtagWarningAt) {
    issues.push(
      issue(
        "platform.hashtag-spam",
        "warning",
        `${hashtags.length} hashtags is above the ${config.hashtagWarningAt} recommended on ${platform.name}.`,
        excerptAt(text, hashtags[0]!.index, hashtags[0]!.value.length),
        hashtags[0]!.index,
        "Cut the tags that are not part of the conversation.",
      ),
    );
  }

  const emojis = findAll(text, EMOJI_PATTERN);
  if (emojis.length >= config.emojiCriticalAt) {
    issues.push(
      issue(
        "platform.emoji-density",
        "critical",
        `${emojis.length} emoji in one post; they substitute for a claim and read as promotional.`,
        excerptAt(text, emojis[0]!.index, 2),
        emojis[0]!.index,
        "Remove the emoji and state the claim. At most one emoji, and only if the community uses them.",
      ),
    );
  } else if (emojis.length >= config.emojiWarningAt) {
    issues.push(
      issue(
        "platform.emoji-density",
        "warning",
        `${emojis.length} emoji is above the native density for ${platform.name}.`,
        excerptAt(text, emojis[0]!.index, 2),
        emojis[0]!.index,
        "Keep at most one emoji, or none.",
      ),
    );
  }
  if (parsed.platform === "x" && findAll(text, /🚀/gu).length >= 2) {
    issues.push(
      issue(
        "platform.rocket-emoji",
        "warning",
        "Repeated rocket emoji is a launch-bro cliché on X.",
        excerptAt(text, text.indexOf("🚀"), 2),
        Math.max(0, text.indexOf("🚀")),
        "Delete the rockets; the claim should carry the energy.",
      ),
    );
  }

  const caps = findAll(text, ALL_CAPS_PATTERN);
  if (caps.length >= 3 || (words >= 8 && percent(caps.length, words) > 0.2)) {
    issues.push(
      issue(
        "platform.all-caps",
        "warning",
        `${caps.length} all-caps words; shouting is a hard-sell signal.`,
        excerptAt(text, caps[0]!.index, caps[0]!.value.length),
        caps[0]!.index,
        "Use normal case and let the facts carry emphasis.",
      ),
    );
  }

  for (const match of findAll(text, UPVOTE_ASK)) {
    issues.push(
      issue(
        "platform.upvote-ask",
        "critical",
        "Asking for upvotes or votes is a moderation offense on Reddit, HN, and Product Hunt.",
        excerptAt(text, match.index, match.value.length),
        match.index,
        "Delete the ask. Earn attention with the post and reply in the thread.",
      ),
    );
  }

  for (const match of findAll(text, ENGAGEMENT_BAIT)) {
    issues.push(
      issue(
        "platform.engagement-bait",
        parsed.platform === "x" ? "critical" : "warning",
        "Engagement bait (“comment YES”, “follow for more”, “agree?”) is penalized in this community.",
        excerptAt(text, match.index, match.value.length),
        match.index,
        "Replace the bait with a real question you want answered.",
      ),
    );
  }

  if (parsed.platform === "reddit") {
    if (
      /\bmy (?:product|tool|app|startup|company)\b/i.test(text) &&
      !/\bi (?:built|made|created|founded|work at|am the founder)\b/i.test(text)
    ) {
      issues.push(
        issue(
          "reddit.affiliation",
          "warning",
          "Ownership language appears without an explicit disclosure.",
          excerptAt(text, Math.max(0, text.search(/\bmy (?:product|tool|app|startup|company)\b/i)), 30),
          Math.max(0, text.search(/\bmy (?:product|tool|app|startup|company)\b/i)),
          "Say “I built this” in the first paragraph. Hidden affiliation is the fastest route to a ban.",
        ),
      );
    }
    if (/\b(?:affiliate|referral code|link in bio)\b/i.test(text)) {
      issues.push(
        issue(
          "reddit.affiliate",
          "critical",
          "Affiliate or referral language is treated as undisclosed promotion on Reddit.",
          excerptAt(text, Math.max(0, text.search(/\b(?:affiliate|referral code|link in bio)\b/i)), 30),
          Math.max(0, text.search(/\b(?:affiliate|referral code|link in bio)\b/i)),
          "Remove the referral code, or disclose the relationship in plain language before the link.",
        ),
      );
    }
  }

  if (parsed.platform === "x") {
    if (findAll(text, /(?:^|\s)#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+){2,}/gu).length > 0) {
      issues.push(
        issue(
          "x.hashtag-wall",
          "critical",
          "Three or more adjacent hashtags form a hashtag wall on X.",
          excerptAt(text, Math.max(0, text.search(/#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+){2,}/u)), 60),
          Math.max(0, text.search(/#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+){2,}/u)),
          "Keep at most two tags, separated by real sentences.",
        ),
      );
    }
    if (findAll(text, /(?:^|\s)@\w+/gu).length > 3) {
      issues.push(
        issue(
          "x.mass-tagging",
          "warning",
          "Mass-tagging accounts for reach is a spam signal on X.",
          excerptAt(text, Math.max(0, text.search(/(?:^|\s)@\w+/u)), 30),
          Math.max(0, text.search(/(?:^|\s)@\w+/u)),
          "Tag only people who are actually part of the conversation.",
        ),
      );
    }
    if (linkCount > 0 && findAll(text.slice(0, 120), LINK_PATTERN).length > 0) {
      issues.push(
        issue(
          "x.link-in-hook",
          "info",
          "A link in the first line pulls readers out of the post and reduces reach.",
          excerptAt(text, links[0]?.index ?? 0, links[0]?.value.length ?? 0),
          links[0]?.index ?? 0,
          "Move the link to a reply.",
        ),
      );
    }
  }

  if (parsed.platform === "hackernews") {
    const firstLineRaw = text.split(/\r?\n/, 1)[0] ?? "";
    const firstLine = firstLineRaw.trim();
    const firstLineOffset = firstLineRaw.length - firstLineRaw.trimStart().length;
    if (/^show hn:/iu.test(firstLine)) {
      if (firstLine.length > HN_SHOW_TITLE_MAX_LENGTH) {
        const overBy = firstLine.length - HN_SHOW_TITLE_MAX_LENGTH;
        issues.push(
          issue(
            AUDIT_RULE_IDS.hnShowTitleLength,
            overBy > HN_SHOW_TITLE_CRITICAL_OVERFLOW ? "critical" : "warning",
            `The Show HN title is ${firstLine.length} characters; the working limit for the whole first line is ${HN_SHOW_TITLE_MAX_LENGTH}.`,
            excerptAt(text, firstLineOffset, firstLine.length),
            firstLineOffset,
            `Cut ${overBy} character${overBy === 1 ? "" : "s"} to keep the whole line at ${HN_SHOW_TITLE_MAX_LENGTH} or fewer. For example: “${shortenShowHnTitle(firstLine)}”.`,
          ),
        );
      }
      const hype = findAll(firstLine, HN_SHOW_TITLE_HYPE_PATTERN);
      if (hype.length > 0) {
        const first = hype[0]!;
        const absoluteIndex = firstLineOffset + first.index;
        issues.push(
          issue(
            AUDIT_RULE_IDS.hnShowTitleHype,
            "warning",
            `Show HN titles avoid marketing adjectives; “${first.value}” is a launch adjective, not a description.`,
            excerptAt(text, absoluteIndex, first.value.length),
            absoluteIndex,
            "Name the literal thing it does. For example: `Show HN: Notes2Tickets – meeting notes to tickets in one command`.",
          ),
        );
      }
    }
    if (/^show hn\b/i.test(text) && !/^show hn:/i.test(text)) {
      issues.push(
        issue(
          "hackernews.show-hn-format",
          "warning",
          "Show HN titles use `Show HN: <name> – <what it does>`.",
          excerptAt(text, 0, Math.min(text.length, 40)),
          0,
          "Fix the prefix to `Show HN:` and keep the title literal.",
        ),
      );
    }
    if (/show hn/i.test(text) && !/^show hn:/i.test(text)) {
      issues.push(
        issue(
          "hackernews.show-hn-position",
          "warning",
          "“Show HN” belongs at the start of the title, not in the body.",
          excerptAt(text, Math.max(0, text.search(/show hn/i)), 10),
          Math.max(0, text.search(/show hn/i)),
          "Put `Show HN:` in the title and use the body for why you built it.",
        ),
      );
    }
    if (!/^show hn:/i.test(text) && /\b(?:we (?:built|made|launched|are launching)|our (?:product|startup|app|tool))\b/i.test(text)) {
      issues.push(
        issue(
          "hackernews.self-promo",
          "warning",
          "HN reads first-person product promotion as an ad unless it is a Show HN.",
          excerptAt(text, Math.max(0, text.search(/\b(?:we (?:built|made|launched|are launching)|our (?:product|startup|app|tool))\b/i)), 40),
          Math.max(0, text.search(/\b(?:we (?:built|made|launched|are launching)|our (?:product|startup|app|tool))\b/i)),
          "Use a Show HN with a working link, disclose that you built it, and include a known limitation.",
        ),
      );
    }
    for (const match of findAll(text, HN_SIGNUP_WALL)) {
      if (isNegatedInClause(text, match.index)) {
        continue;
      }
      issues.push(
        issue(
          "hackernews.signup-wall",
          "critical",
          "A Show HN must be usable immediately; a signup wall, waitlist, or demo request is not.",
          excerptAt(text, match.index, match.value.length),
          match.index,
          "Remove the gate. Link directly to the working tool, source, or demo.",
        ),
      );
    }
  }

  if (parsed.platform === "producthunt") {
    if (/\b(?:vote pod|launch[- ]day deal|fake scarcity|limited[- ]time offer)\b/i.test(text)) {
      issues.push(
        issue(
          "producthunt.vote-pod",
          "critical",
          "Vote pods, fake scarcity, and launch-day pressure are the community's cardinal sins.",
          excerptAt(text, Math.max(0, text.search(/\b(?:vote pod|launch[- ]day deal|fake scarcity|limited[- ]time offer)\b/i)), 40),
          Math.max(0, text.search(/\b(?:vote pod|launch[- ]day deal|fake scarcity|limited[- ]time offer)\b/i)),
          "Remove the tactic. State the real offer and the real limitation.",
        ),
      );
    }
    if (/\bai-powered\b/i.test(text) && !/\b(?:model|classifier|rules?|translation|summar(?:y|ize)|extract|rank)\b/i.test(text)) {
      issues.push(
        issue(
          "producthunt.ai-wrapper",
          "warning",
          "“AI-powered” is the only differentiator; Product Hunt has seen this pitch thousands of times.",
          excerptAt(text, Math.max(0, text.search(/\bai-powered\b/i)), 12),
          Math.max(0, text.search(/\bai-powered\b/i)),
          "Name the one task the model performs and the user-visible outcome.",
        ),
      );
    }
  }

  if (parsed.platform === "devto") {
    for (const match of findAll(text, AFFILIATE_PATTERN)) {
      if (!/\b(?:disclose|disclosure|i may earn|paid partnership|sponsored by|contains affiliate)\b/i.test(text)) {
        issues.push(
          issue(
            "devto.undisclosed-affiliate",
            "warning",
            "Affiliate or sponsorship language appears without a disclosure.",
            excerptAt(text, match.index, match.value.length),
            match.index,
            "Disclose the relationship in plain language next to the link.",
          ),
        );
      }
    }
    if (/\b(?:you won'?t believe|top \d+|this one trick|one weird trick)\b/i.test(text)) {
      issues.push(
        issue(
          "devto.clickbait",
          "warning",
          "Clickbait title pattern; Dev.to readers reward specific, searchable titles.",
          excerptAt(text, Math.max(0, text.search(/\b(?:you won'?t believe|top \d+|this one trick|one weird trick)\b/i)), 40),
          Math.max(0, text.search(/\b(?:you won'?t believe|top \d+|this one trick|one weird trick)\b/i)),
          "State the problem and the outcome in the title.",
        ),
      );
    }
    if (/\b(?:follow me|subscribe to my newsletter|drop a comment below)\b/i.test(text)) {
      issues.push(
        issue(
          "devto.follow-ask",
          "warning",
          "Follow or newsletter asks in the body read as list-building, not teaching.",
          excerptAt(text, Math.max(0, text.search(/\b(?:follow me|subscribe to my newsletter|drop a comment below)\b/i)), 40),
          Math.max(0, text.search(/\b(?:follow me|subscribe to my newsletter|drop a comment below)\b/i)),
          "Cut the ask. End with a question about the technique.",
        ),
      );
    }
  }

  const deduped = dedupeIssues(issues);
  const critical = deduped.filter((entry) => entry.severity === "critical").length;
  const warning = deduped.filter((entry) => entry.severity === "warning").length;
  const info = deduped.filter((entry) => entry.severity === "info").length;

  // Score = 100 - 20/critical - 6/warning (info costs 0)
  //         + specificity adjustment (-14…+6) + sentence-variety adjustment (-6…+4),
  // clamped to 0–100. A draft passes only when it has no critical issue and scores ≥ 60.
  // A clean but generic draft lands around 80–92; a dense, specific issue-free draft 95–100.
  const specificity = specificityScore(text, words);
  const variety = sentenceVarietyScore(sentenceParts);
  const specificityAdjustment = clamp(Math.round((specificity - 70) / 5), -14, 6);
  const varietyAdjustment = clamp(Math.round((variety - 60) / 10), -6, 4);
  const score = clamp(
    100 - (critical * 20 + warning * 6) + specificityAdjustment + varietyAdjustment,
    0,
    100,
  );
  const pass = critical === 0 && score >= PASS_SCORE;
  const reason = pass
    ? "No critical issues."
    : critical > 0
      ? `${critical} critical issue${critical === 1 ? "" : "s"} must be fixed.`
      : `Score is below the pass threshold of ${PASS_SCORE}.`;

  return {
    score,
    pass,
    issues: deduped,
    summary: `${platform.name}: ${score}/100, ${pass ? "pass" : "fail"}. ${critical} critical, ${warning} warning${warning === 1 ? "" : "s"}, ${info} info. ${reason}`,
  };
}

function dedupeIssues(issues: AuditIssue[]): AuditIssue[] {
  const seen = new Set<string>();
  const result: AuditIssue[] = [];
  for (const entry of issues.sort(compareIssues)) {
    const key = `${entry.ruleId}:${entry.index}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(entry);
  }
  return result;
}

/** Keep a suggested Show HN title at or below the working limit, cutting on a word. */
function shortenShowHnTitle(title: string): string {
  if (title.length <= HN_SHOW_TITLE_MAX_LENGTH) {
    return title;
  }
  const budget = HN_SHOW_TITLE_MAX_LENGTH - 1;
  const sliced = title.slice(0, budget);
  const lastSpace = sliced.lastIndexOf(" ");
  const head = lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced;
  return `${head.trimEnd()}…`;
}

const NUMBER_PATTERN = /\b\d+(?:[.,]\d+)?(?:%|ms|s|x|k|gb|mb)?\b/giu;

const CONCRETE_TERM_PATTERN =
  /\b(?:api|apis|server|servers|file|files|version|versions|commit|commits|branch|branches|database|query|queries|latency|milliseconds?|seconds?|minutes?|hours?|days?|weeks?|months?|users?|customers?|lines?|npm|node|typescript|javascript|python|react|postgres|sqlite|redis|docker|bug|bugs|test|tests|deploy|deployed|release|releases|endpoint|endpoints|table|tables|column|columns|schema|config|log|logs|error|errors|build|builds|buffer|memory|cpu|disk|token|tokens|index|indexes|requests?|cache|queue|worker|workers|screenshot|code|repo|repository|tickets?|notes?|spreadsheet)\b/giu;

const ACTION_VERB_PATTERN =
  /\b(?:built|made|measured|tested|deleted|replaced|shipped|fixed|ran|wrote|moved|cut|added|removed|broke|failed|worked|cost|saved|spent|reduced|increased|tracked|automated|rewrote|tuned|migrated|switched|dropped)\b/giu;

const VAGUE_PATTERN =
  /\b(?:various|several|many|things?|stuff|solutions?|synergy|innovation|innovative|potential|ecosystem|journey|landscape|seamless(?:ly)?|better|improve[sd]?|value|experience|world|people|everyone|anyone|simple|easy|powerful|modern|robust|comprehensive|holistic|impactful)\b/giu;

/** How concrete the draft is: numbers, technical nouns, and action verbs minus vague filler. */
function specificityScore(text: string, words: number): number {
  if (words === 0) {
    return 0;
  }
  const per100 = (count: number): number => (count / words) * 100;
  const raw =
    14 +
    16 * per100(countMatches(text, NUMBER_PATTERN)) +
    9 * per100(countMatches(text, CONCRETE_TERM_PATTERN)) +
    7 * per100(countMatches(text, ACTION_VERB_PATTERN)) -
    7 * per100(countMatches(text, VAGUE_PATTERN));
  return clamp(raw, 0, 100);
}

/** How varied the draft is: sentence-length spread plus distinct sentence openers. */
function sentenceVarietyScore(sentenceParts: readonly string[]): number {
  const lengths = sentenceParts.map((part) => wordCount(part)).filter((length) => length > 0);
  if (lengths.length < 2) {
    return 35;
  }
  const mean = lengths.reduce((sum, length) => sum + length, 0) / lengths.length;
  const variance =
    lengths.reduce((sum, length) => sum + (length - mean) ** 2, 0) / lengths.length;
  const coefficient = mean > 0 ? Math.sqrt(variance) / mean : 0;
  const lengthVariety = clamp(coefficient * 200, 0, 100);

  const openers = sentenceParts
    .map((part) => part.trim().split(/\s+/u)[0]?.toLowerCase() ?? "")
    .filter((opener) => opener.length > 0);
  const openerVariety =
    openers.length === 0 ? 60 : (new Set(openers).size / openers.length) * 100;

  return clamp(0.55 * lengthVariety + 0.45 * openerVariety, 0, 100);
}

export function countAuditSignals(text: string): {
  words: number;
  sentences: number;
  links: number;
  hashtags: number;
  emojis: number;
} {
  return {
    words: wordCount(text),
    sentences: sentenceCount(text),
    links: countMatches(text, LINK_PATTERN),
    hashtags: countMatches(text, HASHTAG_PATTERN),
    emojis: countMatches(text, EMOJI_PATTERN),
  };
}
