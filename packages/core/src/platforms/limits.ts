import type { PlatformId } from "./types.js";

/**
 * Human-readable hard limits that a native post must respect.
 *
 * These are deliberately conservative and platform-level: a specific
 * subreddit or X account can be stricter, but a variant that breaks these
 * limits cannot be published at all.
 */
export interface PlatformLengthLimit {
  label: string;
  rule: string;
}

export const platformLengthLimits: Record<PlatformId, readonly PlatformLengthLimit[]> = {
  reddit: [
    {
      label: "Title",
      rule: "300 characters maximum, and ideally under 120 so it is readable on mobile. No all-caps and no clickbait teaser.",
    },
    {
      label: "Body",
      rule: "40,000 characters maximum. Aim for roughly 1,200-3,000 characters (about 200-500 words) unless the story genuinely needs more.",
    },
    {
      label: "Paragraphs",
      rule: "Blank line between paragraphs, one idea per paragraph, and no wall of text longer than about five lines.",
    },
    {
      label: "Links and formatting",
      rule: "At most two external links, each with context. Use bullets only for genuinely list-shaped information.",
    },
  ],
  x: [
    {
      label: "Single post",
      rule: "280 characters maximum on the free tier. Write for 280 by default; a longer variant only works for accounts that can publish long posts.",
    },
    {
      label: "Thread",
      rule: "If the idea needs a thread, use 2-6 posts and make each post stand alone. Do not pad a single thought across numbered posts.",
    },
    {
      label: "Lines and hashtags",
      rule: "Short lines, at most 1-2 line breaks, and 0-2 hashtags. No hashtag stuffing and no link in the middle of the hook.",
    },
  ],
  producthunt: [
    {
      label: "Tagline",
      rule: "60 characters maximum. Say what the product does, not how revolutionary it is.",
    },
    {
      label: "Short description",
      rule: "About 260 characters maximum. Lead with the concrete job the product does.",
    },
    {
      label: "First comment",
      rule: "400-1,500 characters. Introduce the makers, the real problem, and one honest limitation; invite specific feedback.",
    },
    {
      label: "Formatting",
      rule: "Short paragraphs, no launch-speak headline stack, and no more than one link plus the product page.",
    },
  ],
  hackernews: [
    {
      label: "Title",
      rule: "80 characters maximum, plain and literal. Show HN titles use `Show HN: <name> – <what it does>` and no other prefix.",
    },
    {
      label: "Body / first comment",
      rule: "Keep the text under roughly 10,000 characters. Show HN needs a working link that opens without an account, plus why you built it and one known limit.",
    },
    {
      label: "Formatting",
      rule: "Plain text only. Short paragraphs separated by blank lines; no markdown headings, bold, emoji, or marketing bullets.",
    },
    {
      label: "Links",
      rule: "One primary link. Do not put a waitlist, signup wall, or tracking redirect between the reader and the thing you built.",
    },
  ],
  devto: [
    {
      label: "Title",
      rule: "About 128 characters, specific and searchable. No clickbait and no vague 'journey' framing.",
    },
    {
      label: "Body",
      rule: "600-2,000 words for a tutorial, shorter for a release note. Include a runnable code block and the error or output it produces.",
    },
    {
      label: "Tags",
      rule: "At most four tags that actually describe the post. No trending-tag stuffing.",
    },
    {
      label: "Links and disclosure",
      rule: "Put the product or affiliate link after the technique, disclose the relationship in plain language, and set the canonical URL when cross-posting.",
    },
  ],
};

export function getPlatformLengthLimits(id: PlatformId): readonly PlatformLengthLimit[] {
  return platformLengthLimits[id];
}

/** Render length limits as a compact prompt section that models can obey. */
export function renderPlatformLengthLimits(id: PlatformId): string {
  return [
    "Length and layout limits (hard constraints; tighten a variant instead of truncating it mid-sentence):",
    ...platformLengthLimits[id].map((limit) => `- ${limit.label}: ${limit.rule}`),
  ].join("\n");
}
