import { getPlatformById } from "@transcreate/core";
import type { Objection, PlatformId, ReplyAngle, SarcasmHit, VibeInput, VibeResult } from "../types.js";
import { vibeInputSchema, vibeResultSchema } from "../types.js";
import { detectSarcasm, detectSlang } from "../data/slang.js";
import { detectObjections } from "../data/objections.js";
import { findAll, wordCount } from "../lib/text.js";

const HEDGE_PATTERN =
  /\b(?:i think|i guess|maybe|perhaps|probably|i'?m not sure|afaik|iirc|in my experience|ymmv|to be fair|tbh|imo|imho)\b/giu;
const HOSTILE_PATTERN =
  /\b(?:stupid|idiot|idiotic|trash|garbage|useless|nonsense|delusional|cope|seethe|clown|moron|scam|grift|shill)\b/giu;
const GRATITUDE_PATTERN =
  /\b(?:thanks|thank you|appreciate|helpful|good point|fair point|nice writeup|great writeup)\b/giu;
const APOLOGY_PATTERN = /\b(?:sorry|my bad|apologies|i was wrong|good catch)\b/giu;
const ASK_PATTERN =
  /\b(?:thoughts|anyone|any advice|recommend|recommendations|how do you|what do you|help|question)\b/giu;
const STATUS_PATTERN =
  /\b(?:as a (?:senior|staff|principal)|senior engineer|staff engineer|10 years|ten years|founder|cto|vp of|principal engineer)\b/giu;
const PROMO_PATTERN =
  /\b(?:my (?:product|tool|app|startup)|our (?:product|tool|app|startup)|launch|waitlist|early access|sign ?up|demo)\b/giu;
const EXCITEMENT_PATTERN = /[!]{2,}|\b(?:love|amazing|awesome|incredible|excited|fantastic)\b/giu;
const QUESTION_PATTERN = /\?/gu;
const EXCLAMATION_PATTERN = /!/gu;
const FIRST_PERSON_PATTERN = /\b(?:i|me|my|mine)\b/giu;
const WE_PATTERN = /\b(?:we|our|us)\b/giu;
const YOU_PATTERN = /\b(?:you|your)\b/giu;
const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu;

/** `!!`, `?!`, `??`, and similar doubles read as disbelief or intensity, not neutral prose. */
const EMPHATIC_PUNCTUATION_PATTERN = /!!|\?!|\?\?|!{2,}/gu;
const CAPS_WORD_PATTERN = /\b[A-Z]{3,}\b/g;

/** A rhetorical challenge to the premise, distinct from a neutral information request. */
const CHALLENGE_PATTERN =
  /\b(?:sure|yeah|right|ok|okay),?\s+because\b|\bbecause (?:that|it) (?:always|never) works\b|\bwhat could (?:possibly )?go wrong\b|\bwho could have (?:guessed|predicted)\b|\b(?:and|so) you think [^.!?\n]{0,80}\?|\btell me again how\b/giu;

function has(text: string, pattern: RegExp): boolean {
  return findAll(text, pattern).length > 0;
}

function count(text: string, pattern: RegExp): number {
  return findAll(text, pattern).length;
}

function vibeSignals(text: string, sarcasm: readonly SarcasmHit[]): string[] {
  const signals: string[] = [];
  const questions = count(text, QUESTION_PATTERN);
  const exclamations = count(text, EXCLAMATION_PATTERN);
  const emojis = count(text, EMOJI_PATTERN);
  const hostile = count(text, HOSTILE_PATTERN);
  const gratitude = count(text, GRATITUDE_PATTERN);
  const hedges = count(text, HEDGE_PATTERN);
  const firstPerson = count(text, FIRST_PERSON_PATTERN);
  const we = count(text, WE_PATTERN);
  const you = count(text, YOU_PATTERN);
  const emphatic = count(text, EMPHATIC_PUNCTUATION_PATTERN);
  const challenge = findAll(text, CHALLENGE_PATTERN);

  // Sarcasm is a real signal, not a footnote. It goes first and suppresses the
  // “no strong tone marker” fallback so the output never contradicts itself.
  if (sarcasm.length > 0) {
    signals.push(
      `Sarcasm marker(s): ${sarcasm.map((entry) => entry.marker).join(", ")}. The literal sentence is not the message.`,
    );
  }
  if (exclamations >= 2 || count(text, EXCITEMENT_PATTERN) >= 2) {
    signals.push(`High emotional temperature: ${exclamations} exclamation mark(s) and enthusiasm language.`);
  }
  if (emphatic > 0) {
    signals.push(
      `Emphatic punctuation (“!!” or “?!”) appears ${emphatic === 1 ? "once" : `${emphatic} times`}; read it as disbelief or intensity, not a neutral statement.`,
    );
  }
  if (challenge.length > 0) {
    signals.push(
      `Challenge pattern: “${challenge[0]!.value.trim()}”. The writer is questioning the premise, not asking for information.`,
    );
  }
  if (questions >= 2) {
    signals.push(`Probing tone: ${questions} question marks; the writer is soliciting a response.`);
  }
  if (hostile >= 2) {
    signals.push(`Friction: ${hostile} hostile markers (insults, dismissal, or “cope/seethe” language).`);
  }
  if (gratitude >= 2) {
    signals.push(`Collegial tone: ${gratitude} gratitude markers.`);
  }
  if (hedges >= 2) {
    signals.push(`Hedged register: ${hedges} hedges; the writer is leaving room to be wrong.`);
  }
  if (firstPerson >= 4) {
    signals.push(`Personal stake: first-person singular appears ${firstPerson} times.`);
  }
  if (we >= 3) {
    signals.push(`Team/collective voice: first-person plural appears ${we} times.`);
  }
  if (you >= 4) {
    signals.push(`Direct address: “you/your” appears ${you} times; the writer is challenging or instructing the reader.`);
  }
  if (emojis >= 3) {
    signals.push(`Informal signal: ${emojis} emoji.`);
  }
  const capsWords = findAll(text, CAPS_WORD_PATTERN);
  const allWords = text.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  const capsShare = allWords.length > 0 ? capsWords.length / allWords.length : 0;
  if (capsWords.length >= 2 && capsShare >= 0.3) {
    signals.push(
      `Shouted emphasis: ${capsWords.length} all-caps word(s) (${capsWords
        .slice(0, 4)
        .map((match) => `“${match.value}”`)
        .join(", ")}).`,
    );
  }
  if (words(text) > 500) {
    signals.push("Long-form context: the post is over 500 words; the argument may be in the middle, not the opening.");
  }
  if (signals.length === 0) {
    signals.push("No strong tone marker. Treat the post as literal until the replies reveal the social temperature.");
  }
  return signals;
}

function words(text: string): number {
  return wordCount(text);
}

function subtextSignals(text: string, platform: PlatformId): string[] {
  const signals: string[] = [];
  const sarcasm = detectSarcasm(text, platform);
  const hedges = findAll(text, HEDGE_PATTERN);
  const apologies = findAll(text, APOLOGY_PATTERN);
  const asks = findAll(text, ASK_PATTERN);
  const status = findAll(text, STATUS_PATTERN);
  const promo = findAll(text, PROMO_PATTERN);

  if (sarcasm.length > 0) {
    signals.push(
      `Sarcasm marker(s): ${sarcasm.map((entry) => entry.marker).join(", ")}. The literal sentence is not the message.`,
    );
  }
  if (hedges.length >= 2) {
    signals.push(
      `Hedging (“${hedges
        .slice(0, 3)
        .map((entry) => entry.value.toLowerCase())
        .join("”, “")}”) may be politeness, uncertainty, or a soft disagreement.`,
    );
  }
  if (apologies.length > 0) {
    signals.push("An apology or concession appears; the writer may be yielding a point or defusing tension.");
  }
  if (asks.length > 0) {
    signals.push(
      `Hidden or explicit ask: “${asks
        .slice(0, 3)
        .map((entry) => entry.value.toLowerCase())
        .join("”, “")}”.`,
    );
  }
  if (status.length > 0) {
    signals.push(
      `Status move: “${status[0]!.value}”. The writer is grounding authority in role or tenure; verify the claim, not the title.`,
    );
  }
  if (promo.length > 0 && (platform === "reddit" || platform === "hackernews")) {
    signals.push(
      `Possible promotion: “${promo[0]!.value}”. On ${getPlatformById(platform).name}, check whether affiliation is disclosed and whether the link is gated.`,
    );
  }
  if (count(text, /\bbut\b/giu) >= 2) {
    signals.push("Multiple “but” turns: the real position may be in the clause after the concession.");
  }
  if (signals.length === 0) {
    signals.push("No strong subtext marker. The post is probably asking for exactly what it says.");
  }
  return signals;
}

function readingFor(signals: string[], kind: "vibe" | "subtext"): string {
  const joined = signals.join(" ").toLowerCase();
  if (joined.includes("hostile") || joined.includes("sarcasm")) {
    return kind === "vibe"
      ? "Defensive, mocking, or combative. The surface words are calmer than the social message."
      : "The writer is arguing with a position or a person, not only asking a question. Answer the objection underneath the words.";
  }
  if (joined.includes("friction")) {
    return kind === "vibe"
      ? "Tense and skeptical. Respect is earned by specifics, not by enthusiasm."
      : "There is a complaint or a rejected claim in the background; find out what happened before defending anything.";
  }
  if (joined.includes("hedged") || joined.includes("uncertainty")) {
    return kind === "vibe"
      ? "Cautious and low-confidence. The writer is inviting correction rather than asserting."
      : "The hedge is an opening. A concrete example or a correction will be received better than agreement.";
  }
  if (joined.includes("enthusiasm") || joined.includes("high emotional temperature")) {
    return kind === "vibe"
      ? "Enthusiastic and informal. The community will reward substance over matching the energy."
      : "The excitement is real, but the ask may be implicit: validation, a co-sign, or a next step.";
  }
  if (joined.includes("collegial") || joined.includes("gratitude")) {
    return kind === "vibe"
      ? "Warm and collegial. A direct, useful reply fits."
      : "The writer is building goodwill; a specific answer is welcome, a pitch is not.";
  }
  return kind === "vibe"
    ? "Neutral or unclear. Read the replies before assigning a mood."
    : "No strong hidden message detected. Take the question at face value.";
}

function culturalCues(text: string, platform: PlatformId): string[] {
  const rule = getPlatformById(platform);
  const cues = rule.communityCulture.slice(0, 3).map((line) => `${rule.name}: ${line}`);
  if (platform === "reddit") {
    cues.push("Check the subreddit's sidebar and pinned rules; the platform default is not the community rule.");
  }
  if (platform === "hackernews") {
    cues.push("HN is plain text and allergic to promotion; a reply that mentions your product must disclose that you built it.");
  }
  if (platform === "x") {
    cues.push("On X, quote-posting a bad take can turn into a ratio; reply directly only when you have a concrete correction.");
  }
  if (platform === "producthunt") {
    cues.push("Product Hunt is maker-to-maker: name the limitation and answer the comment, not the launch score.");
  }
  if (platform === "devto") {
    cues.push("Dev.to readers expect versions, commands, and a reproducible error; a reply without them reads as opinion.");
  }
  if (has(text, /\br\/\w+/iu)) {
    cues.push("A subreddit is named. Its local rules override the generic Reddit playbook.");
  }
  if (has(text, /\bshow hn\b/iu)) {
    cues.push("The thread uses Show HN; the poster is expected to be the builder and to answer technical questions.");
  }
  if (has(text, /\bthis\b/iu) && platform === "reddit") {
    cues.push("“This” as a one-word agreement is native Reddit approval, not a request for more detail.");
  }
  return cues;
}

function replyAngles(
  platform: PlatformId,
  context: { sarcasm: boolean; hostile: boolean },
  objections: readonly Objection[],
): ReplyAngle[] {
  const register: Record<PlatformId, { opener: string; close: string }> = {
    reddit: {
      opener: "Honest question, not a gotcha:",
      close: "Happy to be corrected if I am missing context.",
    },
    x: {
      opener: "I read this differently.",
      close: "What am I missing?",
    },
    hackernews: {
      opener: "I think the interesting part is narrower than that.",
      close: "Do you have a repro or a measurement?",
    },
    producthunt: {
      opener: "Maker here, and this is the part we are least sure about:",
      close: "Tell us where it breaks for you.",
    },
    devto: {
      opener: "This reproduces on my setup with one difference:",
      close: "What version are you on?",
    },
  };
  const entry = register[platform];
  const preface = context.sarcasm ? "Acknowledge the joke once, then answer the point. " : "";
  const caution = context.hostile ? "Do not match the hostility. " : "";

  const angles: ReplyAngle[] = [
    {
      label: "Low-risk acknowledgement",
      stance: "low-risk",
      text: `${preface}${entry.opener} {the specific point you agree with}. In my case {your concrete result or constraint}. ${entry.close}`,
      whyItWorks:
        "Names the exact point instead of performing agreement, gives one piece of evidence, and leaves room for correction.",
      fillIn: "Replace {the specific point…} and {your concrete result…} with facts from the thread and your own work. Do not invent either.",
    },
    {
      label: "Curious probe",
      stance: "curious",
      text: "{One line that shows you read the post}. What was the input or setup where {the claim} broke? I would like to reproduce it before I change my mind.",
      whyItWorks:
        "Asks for the missing evidence without calling the writer wrong; this is the safest way to disagree in a technical community.",
      fillIn: "Put the exact claim in {the claim}. If you cannot name it, ask a smaller question.",
    },
    {
      label: "Mildly contrarian",
      stance: "contrarian",
      text: `${caution}I would push back on {the claim}, not the diagnosis. In my experience {counterexample with a number or version}, so I would keep {the alternative}.`,
      whyItWorks:
        "Disagrees with the proposed fix while validating the problem, which lowers defensiveness and invites a substantive reply.",
      fillIn: "Only use this if you have a real counterexample. A contrarian reply without evidence is noise.",
    },
  ];

  const firstObjection = objections[0];
  if (firstObjection) {
    // Lead with the angle that answers the thread's technical objection; general angles follow.
    angles[0] = {
      label: "Answer the technical objection first",
      stance: "low-risk",
      text: `${preface}The fair part of “${firstObjection.quote}” is worth conceding. The assumption to test is that ${firstObjection.premise}. In my case {the concrete mechanism, data, or measurement that the objection misses}. ${entry.close}`,
      whyItWorks: `The thread's first technical objection is that ${firstObjection.premise}. Answering that premise before defending the product keeps the reply on evidence instead of tone.`,
      fillIn: `${firstObjection.replyHint} Replace the placeholder with a real mechanism, number, or limitation; do not invent one.`,
    };
  }

  return angles;
}

function cautions(
  platform: PlatformId,
  detected: { sarcasm: number; hostile: number; hedges: number; chineseSlang: number },
): string[] {
  const list = [
    "The dictionary gives the usual meaning, not this thread's meaning. Confirm from the replies before reusing slang.",
    "Do not translate idioms word-for-word. If the meaning is unclear, ask a plain question instead of guessing.",
  ];
  if (detected.sarcasm > 0) {
    list.push("Sarcasm is present. Reply to the underlying objection, not the literal sentence, and do not explain the joke.");
  }
  if (detected.hostile > 0) {
    list.push("Hostility markers are present. Keep the reply factual; matching the tone escalates without persuading.");
  }
  if (detected.hedges >= 2) {
    list.push("The writer hedges. That may be politeness rather than weakness; do not over-read it as agreement.");
  }
  if (detected.chineseSlang > 0) {
    list.push("Chinese forum slang is present. It may be playful or self-deprecating; a literal English translation will sound wrong.");
  }
  if (platform === "reddit") {
    list.push("Do not open with a link or mention your product without disclosure; Reddit reads that as promotion.");
  }
  if (platform === "hackernews") {
    list.push("Do not turn an HN reply into a product pitch; even a relevant link needs a technical reason.");
  }
  if (platform === "x") {
    list.push("Avoid quote-dunking. A short correction with a source is safer than a performative thread.");
  }
  if (platform === "producthunt") {
    list.push("Thank once, answer the specific concern, and never ask for upvotes.");
  }
  if (platform === "devto") {
    list.push("Include the version, command, and error. Dev.to replies without reproduction detail read as opinion.");
  }
  return list;
}

/**
 * Deterministic thread-vibe decoder. It never calls a model: it detects known slang, sarcasm
 * markers, and tone signals, then returns a structured analysis scaffold and three reply angles
 * for the host agent (or the human) to fill in.
 */
export function decodeThreadVibe(input: VibeInput): VibeResult {
  const parsed = vibeInputSchema.parse(input);
  const rule = getPlatformById(parsed.platform);
  const slang = detectSlang(parsed.foreignText, parsed.platform);
  const sarcasm = detectSarcasm(parsed.foreignText, parsed.platform);
  const objections = detectObjections(parsed.foreignText);
  const vibeSignalList = vibeSignals(parsed.foreignText, sarcasm);
  const subtextSignalList = subtextSignals(parsed.foreignText, parsed.platform);
  const hostileCount = count(parsed.foreignText, HOSTILE_PATTERN);
  const hedgeCount = count(parsed.foreignText, HEDGE_PATTERN);
  const chineseSlangCount = slang.filter((entry) => /[\u3400-\u9fff]/u.test(entry.term)).length;
  const context = { sarcasm: sarcasm.length > 0, hostile: hostileCount > 0 };

  return vibeResultSchema.parse({
    platform: parsed.platform,
    platformName: rule.name,
    vibe: readingFor(vibeSignalList, "vibe"),
    vibeSignals: vibeSignalList,
    subtext: readingFor(subtextSignalList, "subtext"),
    subtextSignals: subtextSignalList,
    slang,
    sarcasm,
    objections,
    culturalCues: culturalCues(parsed.foreignText, parsed.platform),
    replyAngles: replyAngles(parsed.platform, context, objections),
    cautions: cautions(parsed.platform, {
      sarcasm: sarcasm.length,
      hostile: hostileCount,
      hedges: hedgeCount,
      chineseSlang: chineseSlangCount,
    }),
    framework: [
      "Vibe: name the emotional temperature in one sentence. Is it curious, hostile, resigned, enthusiastic, or performative?",
      "Subtext: state what the poster wants but did not ask for. Look for status moves, a hidden ask, or an argument with someone absent.",
      "Slang: decode each abbreviation or in-group term, then check whether the thread uses it sincerely or ironically.",
      "Cultural cues: identify the community norms that shape the reply: disclosure, links, promotion, and disagreement style.",
      "Reply angles: choose one low-risk reply and at most one contrarian reply. Explain why each fits this thread.",
      "Cautions: list what a non-native reader is most likely to misread or accidentally escalate.",
    ],
  });
}
