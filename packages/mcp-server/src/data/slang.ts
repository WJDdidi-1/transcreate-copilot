import type { PlatformId, SlangHit, SarcasmHit } from "../types.js";
import { escapeRegExp, findAll } from "../lib/text.js";

export interface SlangEntry {
  term: string;
  /** Optional regex source for terms whose literal form is misleading. */
  pattern?: string;
  meaning: string;
  nuance: string;
  kind: SlangHit["kind"];
  platforms: readonly PlatformId[];
}

const REDDIT: readonly PlatformId[] = ["reddit"];
const HN: readonly PlatformId[] = ["hackernews"];
const X: readonly PlatformId[] = ["x"];
const ALL: readonly PlatformId[] = ["reddit", "x", "hackernews", "producthunt", "devto"];

/**
 * A compact but genuinely useful dictionary of community abbreviations, slang, and status
 * markers. It is intentionally deterministic: the tool detects terms and explains their usual
 * meaning, then tells the reader to confirm against the thread's context.
 */
export const SLANG_ENTRIES: readonly SlangEntry[] = [
  // Cross-platform abbreviations.
  { term: "IMO", meaning: "in my opinion", nuance: "Neutral hedging; common in arguments.", kind: "abbreviation", platforms: ALL },
  { term: "IMHO", meaning: "in my humble opinion", nuance: "Often the opposite of humble; can signal a strong take.", kind: "abbreviation", platforms: ALL },
  { term: "AFAIK", meaning: "as far as I know", nuance: "Flags a claim the writer has not verified.", kind: "abbreviation", platforms: ALL },
  { term: "AFAICT", meaning: "as far as I can tell", nuance: "Slightly more analytical than AFAIK.", kind: "abbreviation", platforms: ALL },
  { term: "IIRC", meaning: "if I recall correctly", nuance: "Signals a memory-based claim; check the source.", kind: "abbreviation", platforms: ALL },
  { term: "YMMV", meaning: "your mileage may vary", nuance: "A friendly caveat: my result may not hold for you.", kind: "abbreviation", platforms: ALL },
  { term: "FWIW", meaning: "for what it's worth", nuance: "Softens an opinion or admits low confidence.", kind: "abbreviation", platforms: ALL },
  { term: "TBH", meaning: "to be honest", nuance: "Often precedes a blunt or mildly negative opinion.", kind: "abbreviation", platforms: ALL },
  { term: "TIL", meaning: "today I learned", nuance: "Signals a surprising fact; the comment usually adds context.", kind: "abbreviation", platforms: ALL },
  { term: "TL;DR", pattern: "tl;?dr", meaning: "too long; didn't read", nuance: "A summary marker, or a complaint that the post is bloated.", kind: "abbreviation", platforms: ALL },
  { term: "ELI5", meaning: "explain like I'm five", nuance: "Asks for a simple explanation; common on Reddit.", kind: "abbreviation", platforms: ALL },
  { term: "IANAL", meaning: "I am not a lawyer", nuance: "A disclaimer before legal-adjacent advice.", kind: "abbreviation", platforms: ALL },
  { term: "WDYT", meaning: "what do you think?", nuance: "Direct request for opinions.", kind: "abbreviation", platforms: ALL },
  { term: "ETA", meaning: "estimated time of arrival, or edited to add", nuance: "On Reddit it usually introduces an edit.", kind: "abbreviation", platforms: ALL },
  { term: "FTFY", meaning: "fixed that for you", nuance: "Playful correction; can read as smug.", kind: "abbreviation", platforms: ALL },
  { term: "LGTM", meaning: "looks good to me", nuance: "Approval in a code review; not a compliment about the writing.", kind: "abbreviation", platforms: ALL },
  { term: "SGTM", meaning: "sounds good to me", nuance: "Casual agreement, usually in a work thread.", kind: "abbreviation", platforms: ALL },
  { term: "PTAL", meaning: "please take another look", nuance: "Review request after changes; polite and procedural.", kind: "abbreviation", platforms: ALL },
  { term: "WIP", meaning: "work in progress", nuance: "Sets expectations that quality is unfinished.", kind: "abbreviation", platforms: ALL },
  { term: "MVP", meaning: "minimum viable product", nuance: "In HN threads it can be used literally or as a critique of shallow launches.", kind: "abbreviation", platforms: ALL },
  { term: "POC", meaning: "proof of concept", nuance: "A small demonstration, not a production commitment.", kind: "abbreviation", platforms: ALL },
  { term: "OP", meaning: "original poster", nuance: "Refers to the person who started the thread; addressing OP is neutral.", kind: "abbreviation", platforms: ALL },

  // Reddit-native.
  { term: "AITA", meaning: "am I the asshole?", nuance: "A subreddit ritual: the poster asks for a moral judgment.", kind: "abbreviation", platforms: REDDIT },
  { term: "throwaway", meaning: "a temporary account", nuance: "Signals the poster is hiding identity for a sensitive story.", kind: "culture", platforms: REDDIT },
  { term: "sockpuppet", meaning: "a fake account controlled by someone else", nuance: "Accusation of astroturfing; serious and often reported.", kind: "culture", platforms: REDDIT },
  { term: "astroturf", meaning: "fake grassroots support", nuance: "A brand or founder pretending to be an ordinary user.", kind: "culture", platforms: REDDIT },
  { term: "shill", meaning: "someone promoting a product for money or self-interest", nuance: "A strong insult; being called one ends the conversation.", kind: "status", platforms: REDDIT },
  { term: "brigading", meaning: "outsiders flooding a community to influence it", nuance: "A moderation offense; do not organize it.", kind: "culture", platforms: REDDIT },
  { term: "karma", meaning: "Reddit's accumulated vote score", nuance: "Low or negative karma limits where you can post and how you are read.", kind: "status", platforms: REDDIT },
  { term: "circlejerk", meaning: "an insular group agreeing with itself", nuance: "Mocking a community's self-reinforcing opinions.", kind: "culture", platforms: REDDIT },
  { term: "based", meaning: "admirably uncompromising, or agreeing with a bold take", nuance: "Positive but context-dependent; can be ironic.", kind: "slang", platforms: [...REDDIT, ...X] },
  { term: "cope", meaning: "a rationalization for a loss or flaw", nuance: "Dismissive; often part of an argument rather than a friendly reply.", kind: "slang", platforms: [...REDDIT, ...X] },
  { term: "seethe", meaning: "to be visibly angry while pretending not to be", nuance: "Mocking an opponent's frustration; hostile.", kind: "slang", platforms: [...REDDIT, ...X] },
  { term: "salt", meaning: "bitterness or resentment", nuance: "“Salty” means upset about a loss or criticism.", kind: "slang", platforms: REDDIT },
  { term: "ninja edit", meaning: "editing a post before the edit marker appears", nuance: "Usually harmless; can imply the writer changed the argument.", kind: "culture", platforms: REDDIT },
  { term: "flair", meaning: "a small label attached to a user or post", nuance: "“Flair checks out” means the label explains the comment.", kind: "culture", platforms: REDDIT },
  { term: "mod", meaning: "moderator", nuance: "They can remove posts, lock threads, and ban accounts.", kind: "status", platforms: REDDIT },
  { term: "crosspost", meaning: "reposting the same content to another community", nuance: "Often penalized when the copy is identical and undisclosed.", kind: "culture", platforms: REDDIT },

  // Hacker News-native.
  { term: "Show HN", meaning: "a post presenting something the submitter made", nuance: "Must be usable now, without a signup wall; self-promo is expected but must be disclosed.", kind: "culture", platforms: HN },
  { term: "Ask HN", meaning: "a question posed to the HN community", nuance: "The question should come first; disguised promotion is punished.", kind: "culture", platforms: HN },
  { term: "Tell HN", meaning: "a story or announcement shared with HN", nuance: "Usually personal experience, not a product launch.", kind: "culture", platforms: HN },
  { term: "Launch HN", meaning: "an official YC startup launch thread", nuance: "Reserved for YC companies; do not imitate it casually.", kind: "culture", platforms: HN },
  { term: "Offer HN", meaning: "a post offering help, a discount, or a service", nuance: "Community service framing; must be genuinely useful.", kind: "culture", platforms: HN },
  { term: "HN", meaning: "Hacker News", nuance: "The site itself; also used as a compliment for a technical audience.", kind: "abbreviation", platforms: HN },
  { term: "YC", meaning: "Y Combinator", nuance: "The accelerator; its norms and network are a recurring topic.", kind: "abbreviation", platforms: HN },
  { term: "FAANG", meaning: "Facebook, Amazon, Apple, Netflix, Google", nuance: "Shorthand for large tech employers; often used in career or compensation threads.", kind: "abbreviation", platforms: HN },
  { term: "bikeshed", meaning: "to argue about a trivial detail", nuance: "A critique of misplaced attention, not a compliment.", kind: "slang", platforms: HN },
  { term: "yak shaving", meaning: "being forced through unrelated tasks before the real task", nuance: "Self-deprecating and specific to engineering work.", kind: "slang", platforms: HN },
  { term: "footgun", meaning: "a design that makes it easy to hurt yourself", nuance: "A technical criticism; usually expects an explanation or fix.", kind: "slang", platforms: HN },
  { term: "bikeshedding", meaning: "spending time on trivia while ignoring the hard problem", nuance: "Common in architecture and naming arguments.", kind: "slang", platforms: HN },
  { term: "flagged", meaning: "reported to moderators and hidden", nuance: "A signal the community rejected the post, often for promotion.", kind: "status", platforms: HN },
  { term: "dead", meaning: "hidden or downranked by HN's moderation", nuance: "A comment can be dead without the author knowing.", kind: "status", platforms: HN },
  { term: "hellban", meaning: "a shadow ban where posts are invisible to others", nuance: "Historical HN/forum term; serious moderation state.", kind: "status", platforms: HN },
  { term: "whoishiring", meaning: "the monthly HN hiring thread", nuance: "A specific recurring thread; relevant only in job context.", kind: "culture", platforms: HN },
  { term: "s/", pattern: "\\bs/", meaning: "a proposed substitution in a comment", nuance: "Usually `s/old/new/`, a compact way to correct wording.", kind: "culture", platforms: HN },

  // X-native.
  { term: "ratio", meaning: "a reply getting more engagement than the original post", nuance: "Usually means the original take was rejected; quoting it can amplify the loss.", kind: "slang", platforms: X },
  { term: "ratioed", meaning: "having a post overtaken by critical replies", nuance: "A public loss of standing; do not celebrate it in a brand voice.", kind: "slang", platforms: X },
  { term: "QT", meaning: "quote tweet", nuance: "Adds commentary while preserving the original; often used to disagree.", kind: "abbreviation", platforms: X },
  { term: "subtweet", meaning: "a post about someone without naming them", nuance: "Passive-aggressive; readers expect context or drama.", kind: "slang", platforms: X },
  { term: "hot take", meaning: "a deliberately provocative opinion", nuance: "Signals low evidence and high confidence; often invites pushback.", kind: "slang", platforms: X },
  { term: "CT", meaning: "Crypto Twitter", nuance: "A specific subculture with its own hype cycle and vocabulary.", kind: "abbreviation", platforms: X },
  { term: "ngl", meaning: "not going to lie", nuance: "Precedes a candid admission or mild criticism.", kind: "abbreviation", platforms: X },
  { term: "lowkey", meaning: "slightly, quietly, or secretly", nuance: "Softens a claim; its opposite is “highkey”.", kind: "slang", platforms: X },
  { term: "highkey", meaning: "openly, strongly, without shame", nuance: "Intensifies the statement.", kind: "slang", platforms: X },
  { term: "fr", meaning: "for real", nuance: "Agreement or emphasis; not a literal request for proof.", kind: "abbreviation", platforms: X },
  { term: "smh", meaning: "shaking my head", nuance: "Disappointment or disbelief; mildly dismissive.", kind: "abbreviation", platforms: X },
  { term: "L", meaning: "a loss or a bad take", nuance: "“Take the L” means accept the failure; hostile in arguments.", kind: "slang", platforms: X },
  { term: "W", meaning: "a win or a good take", nuance: "“Big W” is praise; can be ironic.", kind: "slang", platforms: X },
  { term: "touch grass", meaning: "log off and reconnect with the real world", nuance: "An insult suggesting someone is too online.", kind: "slang", platforms: X },
  { term: "reply guy", meaning: "someone who replies to every post with unsolicited takes", nuance: "A status insult; avoid the behavior, not just the label.", kind: "status", platforms: X },
  { term: "doomposting", meaning: "repeatedly posting pessimistic or catastrophic takes", nuance: "Often about AI, politics, or climate; engagement-driven.", kind: "slang", platforms: X },
  { term: "shitpost", meaning: "a deliberately low-effort or absurd post", nuance: "In-group humor; brands imitating it usually fail.", kind: "slang", platforms: X },
  { term: "banger", meaning: "an exceptionally good post or line", nuance: "Praise from peers; not a product description.", kind: "slang", platforms: X },
  { term: "mid", meaning: "mediocre or unimpressive", nuance: "Dismissive; often used about products and takes.", kind: "slang", platforms: X },
  { term: "no cap", meaning: "no lie; seriously", nuance: "Emphasizes sincerity; can be playful.", kind: "slang", platforms: X },
  { term: "iykyk", meaning: "if you know, you know", nuance: "Creates an in-group; excludes newcomers by design.", kind: "abbreviation", platforms: X },
  { term: "main character", meaning: "someone acting as if the situation revolves around them", nuance: "Mocking self-centered behavior.", kind: "slang", platforms: X },
  { term: "it's giving", meaning: "it resembles or evokes", nuance: "Playful, often followed by a vibe or reference.", kind: "slang", platforms: X },
  { term: "copium", meaning: "a fictional drug taken to cope with a loss", nuance: "Mocking someone's rationalization; hostile.", kind: "slang", platforms: X },
  { term: "rent free", meaning: "living in someone's head without paying", nuance: "Says the target is obsessed; often a comeback.", kind: "slang", platforms: X },

  // Chinese internet and translationese markers, for cross-language decoding.
  { term: "楼主", meaning: "thread starter / OP", nuance: "Neutral address for the person who opened the thread.", kind: "culture", platforms: ALL },
  { term: "大佬", meaning: "expert / big shot", nuance: "Respectful, sometimes playful; overuse reads like flattery.", kind: "status", platforms: ALL },
  { term: "蹲一个", meaning: "waiting for an answer or a follow-up", nuance: "Low-effort but accepted in Chinese tech forums.", kind: "slang", platforms: ALL },
  { term: "白嫖", meaning: "using something free without contributing", nuance: "Self-deprecating when used about oneself; accusatory when used about others.", kind: "slang", platforms: ALL },
  { term: "插眼", meaning: "marking a thread to return later", nuance: "Adds no content; some communities treat it as noise.", kind: "slang", platforms: ALL },
  { term: "踩坑", meaning: "hitting a known trap or failure", nuance: "A trust signal when paired with a specific version or error.", kind: "slang", platforms: ALL },
  { term: "避坑", meaning: "warning others away from a trap", nuance: "Needs concrete evidence; vague warnings read as complaints.", kind: "slang", platforms: ALL },
  { term: "真香", meaning: "reluctant conversion after mocking something", nuance: "Self-deprecating humor; hard to translate literally.", kind: "slang", platforms: ALL },
  { term: "劝退", meaning: "talking someone out of trying something", nuance: "Can be honest advice or gatekeeping.", kind: "slang", platforms: ALL },
  { term: "智商税", meaning: "a purchase that feels like a tax on stupidity", nuance: "Harsh criticism; do not use it about a competitor in public.", kind: "slang", platforms: ALL },
  { term: "割韭菜", meaning: "exploiting inexperienced people repeatedly", nuance: "Strong accusation; signals deep distrust of a business.", kind: "slang", platforms: ALL },
  { term: "干货", meaning: "practical, substantive content", nuance: "Positive, but overused in titles to promise more than the post delivers.", kind: "status", platforms: ALL },
  { term: "阴阳怪气", meaning: "passive-aggressive, sarcastic phrasing", nuance: "The Chinese equivalent of tone that smiles while attacking.", kind: "sarcasm", platforms: ALL },
  { term: "凡尔赛", meaning: "a humblebrag", nuance: "Mocking someone who disguises a boast as a complaint.", kind: "slang", platforms: ALL },
  { term: "破防", meaning: "emotionally overwhelmed or triggered", nuance: "Can be sincere or mocking depending on context.", kind: "slang", platforms: ALL },
  { term: "麻了", meaning: "numb or exhausted by a situation", nuance: "Resigned frustration, usually not literal.", kind: "slang", platforms: ALL },
  { term: "典", meaning: "a textbook example, usually of something bad", nuance: "One-character dismissal; highly context-dependent.", kind: "slang", platforms: ALL },
  { term: "急", meaning: "someone is rattled or desperate", nuance: "A one-character provocation; hostile in arguments.", kind: "slang", platforms: ALL },
];

export interface SarcasmEntry {
  marker: string;
  pattern?: string;
  reading: string;
  caution: string;
}

export const SARCASM_ENTRIES: readonly SarcasmEntry[] = [
  {
    marker: "/s",
    pattern: "/s\\b",
    reading: "The writer is explicitly tagging the preceding sentence as sarcasm.",
    caution: "Do not reply literally; acknowledge the joke or answer the underlying point.",
  },
  {
    marker: "good luck with that",
    pattern: "good luck with (?:that|this)",
    reading: "Dismissal disguised as encouragement; the writer expects failure.",
    caution: "Answer the objection, not the tone. Do not match the condescension.",
  },
  {
    marker: "oh great",
    pattern: "oh,? great",
    reading: "Mock enthusiasm about a bad development.",
    caution: "Treat it as frustration, not agreement.",
  },
  {
    marker: "thanks, I hate it",
    pattern: "thanks,? i hate it",
    reading: "Ironic dislike; the writer is amused and repelled at once.",
    caution: "Playful, not a factual review. Do not cite it as user feedback.",
  },
  {
    marker: "what could go wrong",
    pattern: "what could (?:possibly )?go wrong",
    reading: "Rhetorical foreshadowing; the writer expects a failure.",
    caution: "Name the risk being hinted at instead of defending the plan.",
  },
  {
    marker: "bold strategy",
    pattern: "bold (?:strategy|move)",
    reading: "Mocking a plan the writer considers obviously bad.",
    caution: "Ask for the failure mode they see; do not perform confidence.",
  },
  {
    marker: "username checks out",
    pattern: "username checks out",
    reading: "The handle appears to explain the comment; a playful status move.",
    caution: "Harmless banter. Do not treat it as a substantive argument.",
  },
  {
    marker: "flair checks out",
    pattern: "flair checks out",
    reading: "The user's flair appears to explain the comment; in-group joke.",
    caution: "Subreddit-specific. Do not reuse it without knowing the flair.",
  },
  {
    marker: "tell me you ... without telling me",
    pattern: "tell me you .{0,60} without telling me",
    reading: "Indirect mockery through a recognizable stereotype.",
    caution: "The target is a behavior, not necessarily the person; avoid escalating.",
  },
  {
    marker: "surely",
    pattern: "\\bsurely\\b",
    reading: "Feigned confidence, often sarcastic when the outcome is doubtful.",
    caution: "Check the sentence: it can also be a genuine formal adverb.",
  },
  {
    marker: "as is tradition",
    pattern: "as is tradition",
    reading: "Fatalistic joke about a predictable failure repeating.",
    caution: "Acknowledge the pattern rather than defending the exception.",
  },
  {
    marker: "this is fine",
    pattern: "this is fine",
    reading: "Denial humor; the situation is visibly not fine.",
    caution: "Read it as stress, not reassurance.",
  },
  {
    marker: "cool story bro",
    pattern: "cool story,? (?:bro|bruh)",
    reading: "Dismissal of a long or self-serving anecdote.",
    caution: "Hostile; do not respond with another long story.",
  },
  {
    marker: "inb4",
    pattern: "\\binb4\\b",
    reading: "Pre-empting a predictable reply before it arrives.",
    caution: "Often meta-commentary; answer the actual question if there is one.",
  },
  {
    marker: "whoosh",
    pattern: "\\bwho+sh\\b",
    reading: "The joke went over someone's head.",
    caution: "Explaining the joke usually makes it worse; move on.",
  },
  {
    marker: "bless your heart",
    pattern: "bless your heart",
    reading: "In US Southern English, often condescension disguised as sympathy.",
    caution: "Tone depends on region and relationship; do not assume warmth.",
  },
  {
    marker: "with all due respect",
    pattern: "with all due respect",
    reading: "A formal prelude to strong disagreement.",
    caution: "The disagreement is the content; do not stop at the courtesy.",
  },
  {
    marker: "imagine thinking",
    pattern: "imagine (?:thinking|believing)",
    reading: "Contempt for an opinion, framed as obvious nonsense.",
    caution: "Hostile; responding in kind escalates without persuading.",
  },
  {
    marker: "I'm sure that will work",
    pattern: "i'?m sure (?:that|it) will work",
    reading: "Skepticism disguised as confidence.",
    caution: "Ask what evidence would change their mind.",
  },
];

export function buildTermPattern(term: string): string {
  if (/[\u3400-\u9fff]/u.test(term)) {
    // CJK Terms are usually glued to other characters, so word boundaries do not work.
    return escapeRegExp(term);
  }
  return `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`;
}

export function detectSlang(text: string, platform: PlatformId): SlangHit[] {
  const hits: SlangHit[] = [];
  for (const entry of SLANG_ENTRIES) {
    if (!entry.platforms.includes(platform)) {
      continue;
    }
    const source = entry.pattern ?? buildTermPattern(entry.term);
    const matches = findAll(text, new RegExp(source, "giu"));
    if (matches.length === 0) {
      continue;
    }
    hits.push({
      term: entry.term,
      meaning: entry.meaning,
      nuance: entry.nuance,
      kind: entry.kind,
      occurrences: matches.length,
    });
  }
  return hits.sort((a, b) => b.occurrences - a.occurrences || a.term.localeCompare(b.term));
}

export function detectSarcasm(text: string, platform: PlatformId): SarcasmHit[] {  const hits: SarcasmHit[] = [];
  for (const entry of SARCASM_ENTRIES) {
    const source =
      entry.pattern ??
      buildTermPattern(entry.marker);
    if (findAll(text, new RegExp(source, "giu")).length === 0) {
      continue;
    }
    // X and Reddit are the primary sarcasm venues; HN uses it too but far more dryly.
    if (platform === "producthunt" || platform === "devto") {
      continue;
    }
    hits.push({ marker: entry.marker, reading: entry.reading, caution: entry.caution });
  }
  return hits;
}
