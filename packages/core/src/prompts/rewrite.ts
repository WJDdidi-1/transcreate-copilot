import { z } from "zod";
import { getPlatformById } from "../platforms/index.js";
import { renderPlatformContext } from "./platform-context.js";
import {
  TONE_GUIDANCE,
  transcreateInputSchema,
  transcreateToneSchema,
  type TranscreateInput,
} from "./transcreate.js";
import { renderWritingVoiceGuidance } from "./writing-voice.js";

/**
 * In-place rewrite input. It is the same shape as a transcreation run, so the
 * trigger engine and the drawer share validation, platform rules, and tone
 * guidance. `targetLang` decides the language written back into the field.
 */
export const rewriteInputSchema = transcreateInputSchema;
export type RewriteInput = TranscreateInput;
export type RewriteTone = z.infer<typeof transcreateToneSchema>;

export const rewriteVariantSchema = z.object({
  label: z.string().min(1),
  text: z.string().min(1),
});

export type RewriteVariant = z.infer<typeof rewriteVariantSchema>;

/**
 * Three field-ready variants. There is no cultural-warning or cliché analysis:
 * the in-place bar only needs text it can swap into the composer instantly.
 */
export const rewriteResponseSchema = z.object({
  variants: z.array(rewriteVariantSchema).length(3),
});

export type RewriteResponse = z.infer<typeof rewriteResponseSchema>;

const RESPONSE_CONTRACT = `Return exactly one JSON object, with no markdown fences and no prose outside it:
{
  "variants": [
    {
      "label": "short name for this angle",
      "text": "the complete rewritten draft, ready to publish"
    }
  ]
}`;

/**
 * Build the system + user prompts for an in-place rewrite.
 *
 * The prompt is deliberately tighter than the three-variant transcreation
 * prompt: no warnings, no cliché list, no "why it works". Every token is spent
 * on producing text that can be dropped straight back into the composer.
 */
export function buildRewritePrompts(input: RewriteInput): { system: string; user: string } {
  const parsed = rewriteInputSchema.parse(input);
  const platform = getPlatformById(parsed.targetPlatform);
  const targetLang = parsed.targetLang?.trim();

  const system = [
    "You are TransCreate Copilot's in-place rewrite engine.",
    "You rewrite a draft so it reads like a long-time member of one online community wrote it natively, never like a translation or an AI assistant.",
    "Preserve every real claim, number, and constraint in the source. Never invent facts, customers, metrics, or personal experiences.",
    "Remove translationese, corporate voice, and generic AI marketing cadence.",
    `You are writing for ${platform.name}. Its unwritten rules are binding constraints.`,
    renderWritingVoiceGuidance(),
    targetLang
      ? `You write in ${targetLang}. Every character of every variant must be natural ${targetLang} for this community.`
      : "You write in the target community's native language (English for Reddit, X, and Product Hunt).",
    "Return strict JSON only. Do not wrap it in a code fence. Do not add commentary.",
  ].join(" ");

  const personalization: string[] = [];
  if (parsed.personaBio) {
    personalization.push("Creator persona and product background (voice only, never facts):", parsed.personaBio, "");
  }
  if (parsed.contextSnippet) {
    personalization.push("Decoded context from the surrounding conversation:", parsed.contextSnippet, "");
  }

  const user = [
    `TASK: Rewrite the ${parsed.sourceLang} draft below into three publish-ready ${platform.name} versions.`,
    targetLang ? `OUTPUT LANGUAGE: ${targetLang}.` : "OUTPUT LANGUAGE: the community's native language.",
    "",
    renderPlatformContext(platform),
    "",
    `TONE: ${parsed.tone} — ${TONE_GUIDANCE[parsed.tone]}`,
    "The three variants must use genuinely different angles, not three paraphrases of the same sentence.",
    "",
    ...personalization,
    "SOURCE DRAFT:",
    "<<<SOURCE",
    parsed.sourceText,
    "SOURCE",
    "",
    "REQUIREMENTS:",
    "- Exactly 3 variants. Each must be complete and publishable as-is.",
    "- Keep the writer's intent, facts, and level of certainty; sharpen the delivery only.",
    "- Follow the platform's structure and length expectations; treat red flags as hard prohibitions.",
    "- The result replaces the draft in the user's composer, so output only the post body: no commentary, no quotation marks around it, no 'Here is' preamble.",
    "",
    RESPONSE_CONTRACT,
  ].join("\n");

  return { system, user };
}
