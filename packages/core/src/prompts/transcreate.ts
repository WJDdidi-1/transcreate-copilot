import { z } from "zod";
import { getPlatformById, platformIdSchema, renderPlatformLengthLimits } from "../platforms/index.js";
import { renderPlatformContext } from "./platform-context.js";
import { renderWritingVoiceGuidance } from "./writing-voice.js";

export const transcreateToneSchema = z.enum(["casual", "technical", "storytelling"]);
export type TranscreateTone = z.infer<typeof transcreateToneSchema>;

export const transcreateInputSchema = z.object({
  sourceText: z.string().trim().min(1, "sourceText must not be empty"),
  sourceLang: z.string().trim().min(1, "sourceLang must not be empty"),
  targetPlatform: platformIdSchema,
  tone: transcreateToneSchema,
  /**
   * Language the variants must be written in (English name, e.g. "Japanese").
   * Omitted for the original behavior: the target community's native language.
   */
  targetLang: z.string().trim().max(80).optional(),
  personaBio: z.string().trim().max(2_000).optional(),
  contextSnippet: z.string().trim().max(8_000).optional(),
});

export type TranscreateInput = z.infer<typeof transcreateInputSchema>;

export const transcreateVariantSchema = z.object({
  label: z.string().min(1),
  text: z.string().min(1),
  whyItWorks: z.string().min(1),
});

export const detectedAiClicheSchema = z.object({
  phrase: z.string().min(1),
  explanation: z.string().min(1),
});

export const transcreateResponseSchema = z.object({
  variants: z.array(transcreateVariantSchema).length(3),
  culturalWarnings: z.array(z.string().min(1)),
  detectedAiCliches: z.array(detectedAiClicheSchema),
});

export type TranscreateResponse = z.infer<typeof transcreateResponseSchema>;
export type TranscreateVariant = z.infer<typeof transcreateVariantSchema>;
export type DetectedAiCliche = z.infer<typeof detectedAiClicheSchema>;

export const TONE_GUIDANCE: Record<TranscreateTone, string> = {
  casual:
    "Conversational and first-person. Use contractions, short sentences, and the phrasing a regular member would type from their phone. Humor is allowed; polish is not. No corporate framing.",
  technical:
    "Precise and evidence-first. Name the stack, the metric, the trade-off, and the caveat. Prefer concrete nouns and verbs over claims. The reader should be able to reproduce or falsify what you say.",
  storytelling:
    "A small, true-feeling narrative: a specific moment of friction, what you tried, where it broke, and what changed. Keep the arc tight and resist adding a moral or a pitch at the end.",
};

export { formatRuleList } from "./platform-context.js";

const RESPONSE_CONTRACT = `Return exactly one JSON object, with no markdown fences and no prose outside it:
{
  "variants": [
    {
      "label": "short name for this angle",
      "text": "the complete post, ready to publish",
      "whyItWorks": "why this angle fits the community and the source intent"
    }
  ],
  "culturalWarnings": [
    "a specific cultural landmine, over-marketing risk, or subtext mismatch in the source draft"
  ],
  "detectedAiCliches": [
    {
      "phrase": "the exact translationese or AI-flavored expression found in the source or a naive translation",
      "explanation": "why it sounds foreign or generated, and what a native writer would do instead"
    }
  ]
}`;

/** Build the system + user prompts for a three-variant transcreation. */
export function buildTranscreatePrompts(input: TranscreateInput): {
  system: string;
  user: string;
} {
  const parsed = transcreateInputSchema.parse(input);
  const platform = getPlatformById(parsed.targetPlatform);

  const system = [
    "You are TransCreate Copilot, a senior cross-cultural transcreation strategist.",
    "You do not translate word-for-word. You reconstruct the writer's intent in the native register of a specific online community, so the result reads like it was written by a long-time member rather than translated or generated.",
    "You understand that literal translation preserves grammar but loses status, humor, subtext, and social risk. You remove translationese, LinkedIn voice, and generic AI marketing cadence.",
    "You are fluent in English internet culture and in the source language. You notice when a claim that is modest in the source becomes boastful in English, when formality reads as distance, and when a Chinese-style four-character phrase becomes empty abstraction.",
    `You are writing for ${platform.name}. Its unwritten rules are binding constraints, not suggestions.`,
    renderWritingVoiceGuidance(),
    "Never invent facts, metrics, customers, or personal experiences that are not present in the source or persona context.",
    "Return strict JSON only. Do not wrap it in a code fence. Do not add commentary.",
  ].join(" ");

  const personalization: string[] = [];
  if (parsed.personaBio) {
    personalization.push(
      "Creator persona and product background (use this to keep the voice consistent; do not turn it into a sales pitch):",
      parsed.personaBio,
      "",
    );
  }
  if (parsed.contextSnippet) {
    personalization.push(
      "Decoded context from the surrounding conversation (use it to resolve tone and references, not as text to copy):",
      parsed.contextSnippet,
      "",
    );
  }

  const user = [
    `TASK: Transcreate the ${parsed.sourceLang} draft below into three publish-ready ${platform.name} variants.`,
    "",
    renderPlatformContext(platform),
    "",
    renderPlatformLengthLimits(platform.id),
    "",
    "TONE FOR THIS RUN:",
    `${parsed.tone}: ${TONE_GUIDANCE[parsed.tone]}`,
    "OUTPUT LANGUAGE:",
    parsed.targetLang
      ? `Write every variant in ${parsed.targetLang}. The community rules still apply, but the prose must read as native ${parsed.targetLang}.`
      : "Write every variant in the target community's native language (English for Reddit, X, and Product Hunt).",
    "The three variants must pursue genuinely different angles (for example: personal story, contrarian observation, practical teardown). Do not produce three paraphrases of the same angle.",
    "",
    ...personalization,
    "SOURCE DRAFT:",
    "<<<SOURCE",
    parsed.sourceText,
    "SOURCE",
    "",
    "REQUIREMENTS:",
    "- Produce exactly 3 variants. Each must be complete and publishable as-is, not an outline.",
    "- Preserve the source's real claims and constraints; sharpen the language, not the facts.",
    "- Remove or replace every banned AI / marketing phrase. If the source contains one, list it in detectedAiCliches with a concrete explanation.",
    "- Respect the platform's structure, formatting rhythm, and community culture. Follow its red-flag list as hard prohibitions.",
    "- culturalWarnings must be specific to this draft and platform, not generic writing advice. An empty array is acceptable only when there is genuinely nothing risky.",
    "- detectedAiCliches should explain the translationese or generated cadence, including literal translations that sound unnatural even if they are grammatically correct.",
    "",
    RESPONSE_CONTRACT,
  ].join("\n");

  return { system, user };
}
