import { platformRules } from "../platforms/index.js";
import { findIllustrativeRanges, isInIllustrativeRange } from "../quality/illustrative.js";

/**
 * Writing-voice rules merged from the owner's local `writing` skill
 * (V2EX 分享创造 threads, GitHub maintainer threads, Hacker News).
 *
 * They extend, rather than replace, the per-platform rule library. Anything
 * already present in a platform blacklist is deduplicated at module load.
 */
export const WRITING_VOICE_BANNED_PHRASES: readonly string[] = [
  // English marketing residue not covered by every platform list.
  "one-stop shop",
  "one-stop solution",
  "paradigm shift",
  "secret sauce",
  "move the needle",
  "low-hanging fruit",
  "boil the ocean",
  "reinvent the wheel",
  "game changing",
  "next-generation",
  "best kept secret",
  "unlock your potential",
  "take your business to the next level",
  // Chinese marketing residue.
  "赋能",
  "闭环",
  "抓手",
  "颠覆",
  "重磅",
  "保姆级",
  "一文读懂",
  "建议收藏",
  "家人们",
  "行业领先",
  "极致体验",
  "全新升级",
  "助力",
] as const;

/** Words that turn a sentence into a memo. Prefer the plain verb on the right. */
export const WEAK_VERB_SUBSTITUTIONS: readonly {
  readonly replace: string;
  readonly with: string;
}[] = [
  { replace: "utilize", with: "use" },
  { replace: "facilitate", with: "help" },
  { replace: "commence", with: "start" },
  { replace: "endeavor", with: "try" },
  { replace: "prior to", with: "before" },
  { replace: "in order to", with: "to" },
  { replace: "in the event that", with: "if" },
  { replace: "at this point in time", with: "now" },
] as const;

/**
 * Register is chosen by the communicative act, not by the topic:
 * a changelog, an issue reply, a launch post, and a comment are four voices.
 */
export const REGISTER_GUIDANCE: readonly {
  readonly register: string;
  readonly shape: string;
  readonly avoid: string;
}[] = [
  {
    register: "changelog / release notes",
    shape: "What changed → why → how to upgrade → known limits. Flat, short, factual.",
    avoid: "Thrilled to announce, major upgrade, all-new experience.",
  },
  {
    register: "issue / PR reply",
    shape: "Confirm the problem → give the next step or minimal repro → state the outcome (fix / won't fix / upstream / need info).",
    avoid: "Thanks for your report, we will look into it. Long defensive essays. Arguing about who is right.",
  },
  {
    register: "launch post (Reddit / V2EX / Dev.to)",
    shape: "Open with a concrete scene, then what it is, three real use cases, the limitation you expect to be asked about, how to get it, one specific question.",
    avoid: "In today's fast-moving AI era, empower, disrupt, all-in-one.",
  },
  {
    register: "HN / technical comment",
    shape: "Short sentences, direct disagreement or a concrete fact, no performance. Lowercase is allowed.",
    avoid: "Corporate openings, turning a comment into a blog post, fake enthusiasm.",
  },
] as const;

/** Prompt-level tone guidance that applies across platforms. */
export const WRITING_VOICE_TONE_GUIDANCE: readonly string[] = [
  "Choose the register before writing: changelog, issue reply, launch post, or community comment. The same fact gets a different voice in each.",
  "Prefer active voice and contractions in community writing. Keep full forms only in formal release notes, security notices, and contracts.",
  "One idea per sentence. Split anything past roughly 25 words. Concrete verbs beat nominalizations: fix, drop, ship, break, catch.",
  "Admit one real limitation. A specific weakness buys more trust than an extra superlative.",
  "Give a next step, not only a conclusion. When declining, state the reason and the condition for revisiting.",
  "Do not perform familiarity. No forced slang, no 'hey friends', no template warmth. One piece of slang at most in a comment, none in a launch title.",
  "Numbers carry their denominator and source. If a number cannot be traced, cut the claim instead of decorating it.",
] as const;

/** Structure notes for launch posts and replies. */
export const WRITING_VOICE_STRUCTURE_NOTES: readonly string[] = [
  "Put a concrete scene before the product name. The first paragraph should make the right reader recognize their own problem.",
  "One claim, one piece of evidence: a command, a version, a screenshot, a reproducible step.",
  "For launch posts: scene → what it is → 3–5 real use cases → the obvious objection and its limitation → how to get it → one specific question.",
  "For maintainer replies: acknowledge → minimal repro or checkpoint → decision → reopen condition. Under five paragraphs.",
  "For changelogs: what changed → why → upgrade path → known limits. No preamble.",
  "Keep the ending a specific question or invitation, not a call to buy, follow, or join a waitlist.",
] as const;

function normalize(phrase: string): string {
  return phrase.trim().toLowerCase();
}

/** Platform blacklists plus writing-voice extras, deduplicated. */
export const ALL_BANNED_PHRASES: readonly string[] = [
  ...new Set([
    ...platformRules.flatMap((rule) => rule.bannedAiPhrases),
    ...WRITING_VOICE_BANNED_PHRASES,
  ]),
];

export interface BannedPhraseHit {
  phrase: string;
  line: number;
  column: number;
  excerpt: string;
}

/**
 * Case-insensitive blacklist scan that works for English and Chinese.
 * It returns every occurrence, with 1-based line and column numbers.
 */
export function scanBannedPhrases(
  text: string,
  phrases: readonly string[] = ALL_BANNED_PHRASES,
  options: { ignoreIllustrative?: boolean } = {},
): BannedPhraseHit[] {
  const haystack = text.toLowerCase();
  const hits: BannedPhraseHit[] = [];
  const illustrativeRanges = options.ignoreIllustrative ? findIllustrativeRanges(text) : [];

  for (const phrase of phrases) {
    const needle = normalize(phrase);
    if (!needle) {
      continue;
    }
    let from = 0;
    for (;;) {
      const index = haystack.indexOf(needle, from);
      if (index === -1) {
        break;
      }
      if (
        illustrativeRanges.length > 0 &&
        isInIllustrativeRange(index, index + phrase.length, illustrativeRanges)
      ) {
        from = index + Math.max(needle.length, 1);
        continue;
      }
      const before = text.slice(0, index);
      const line = before.split("\n").length;
      const lastNewline = before.lastIndexOf("\n");
      const column = index - lastNewline;
      hits.push({
        phrase,
        line,
        column,
        excerpt: excerptAt(text, index, phrase.length),
      });
      from = index + Math.max(needle.length, 1);
    }
  }

  return hits.sort((a, b) => a.line - b.line || a.column - b.column);
}

function excerptAt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 30);
  const end = Math.min(text.length, index + length + 30);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ")}${end < text.length ? "…" : ""}`;
}

/** Render the merged voice rules into a prompt block. */
export function renderWritingVoiceGuidance(): string {
  const registers = REGISTER_GUIDANCE.map(
    (entry) => `- ${entry.register}: ${entry.shape} Avoid: ${entry.avoid}`,
  ).join("\n");
  const tones = WRITING_VOICE_TONE_GUIDANCE.map((line) => `- ${line}`).join("\n");
  const structure = WRITING_VOICE_STRUCTURE_NOTES.map((line) => `- ${line}`).join("\n");
  return [
    "WRITING VOICE (merged from the owner's local writing skill):",
    "Registers:",
    registers,
    "Sentence-level rules:",
    tones,
    "Structure:",
    structure,
  ].join("\n");
}
