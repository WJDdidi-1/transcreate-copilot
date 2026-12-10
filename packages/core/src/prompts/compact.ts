import { getPlatformById } from "../platforms/index.js";
import {
  transcreateInputSchema,
  type TranscreateInput,
  type TranscreateTone,
} from "./transcreate.js";

/**
 * Compact prompt for on-device models (Chrome built-in AI and the ONNX
 * offscreen engine).
 *
 * Small models cannot follow the full platform rule tables or a nested JSON
 * contract. This prompt spends its budget on the only thing the in-place bar
 * needs: one rewritten paragraph, in the target language, in the community's
 * voice. Large configured APIs keep using the full prompt path.
 */

export interface CompactRewritePrompt {
  system: string;
  user: string;
}

const COMPACT_TONE_HINT: Record<TranscreateTone, string> = {
  casual: "casual, first-person, contractions, short sentences",
  technical: "precise, evidence-first, concrete numbers and trade-offs",
  storytelling: "a short true-feeling story: friction, attempt, what changed",
};

/**
 * Build the short system + user pair for an on-device rewrite.
 *
 * Deliberately excludes `renderPlatformContext()`, the writing-voice guidance,
 * and every JSON schema: the result is plain text, not a structured response.
 */
export function buildCompactRewritePrompt(input: TranscreateInput): CompactRewritePrompt {
  const parsed = transcreateInputSchema.parse(input);
  const platform = getPlatformById(parsed.targetPlatform);
  const targetLang = parsed.targetLang?.trim();

  const language = targetLang
    ? targetLang
    : "the community's native language (English for Reddit, X, and Product Hunt)";

  const system = [
    `You rewrite social posts for ${platform.name}.`,
    "Write like a long-time member of that community, never like a translator or an AI assistant.",
    "Keep every fact, number, and claim from the draft. Never invent anything.",
    "Reply with exactly one rewritten paragraph. No preamble, no quotes, no markdown, no JSON.",
  ].join(" ");

  const user = [
    `Platform: ${platform.name}`,
    `Tone: ${parsed.tone} — ${COMPACT_TONE_HINT[parsed.tone]}`,
    `Language: ${language}`,
    "",
    "Draft:",
    parsed.sourceText,
  ].join("\n");

  return { system, user };
}
