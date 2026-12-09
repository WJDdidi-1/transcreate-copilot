import { z } from "zod";
import { getPlatformById, platformIdSchema, renderPlatformLengthLimits } from "../platforms/index.js";
import { renderPlatformContext } from "./platform-context.js";

export const vibeCheckInputSchema = z.object({
  foreignText: z.string().trim().min(1, "foreignText must not be empty"),
  targetPlatform: platformIdSchema,
  nativeLang: z.string().trim().min(1, "nativeLang must not be empty"),
});

export type VibeCheckInput = z.infer<typeof vibeCheckInputSchema>;

export const slangEntrySchema = z.object({
  term: z.string().min(1),
  meaning: z.string().min(1),
  nuance: z.string().optional(),
});

export const replyAngleSchema = z.object({
  label: z.string().min(1),
  text: z.string().min(1),
  whyItWorks: z.string().min(1),
});

export const vibeCheckResponseSchema = z.object({
  vibe: z.string().min(1),
  subtext: z.string().min(1),
  slangAndSubtext: z.array(slangEntrySchema),
  replyAngles: z.array(replyAngleSchema).min(2).max(3),
});

export type VibeCheckResponse = z.infer<typeof vibeCheckResponseSchema>;
export type SlangEntry = z.infer<typeof slangEntrySchema>;
export type ReplyAngle = z.infer<typeof replyAngleSchema>;

const RESPONSE_CONTRACT = `Return exactly one JSON object, with no markdown fences and no prose outside it:
{
  "vibe": "the emotional temperature and social mood in one or two sentences",
  "subtext": "what is actually being communicated between the lines, including status moves, hesitation, jokes, or hostility",
  "slangAndSubtext": [
    {
      "term": "the slang word, abbreviation, or reference",
      "meaning": "what it means here, written in the requested native language",
      "nuance": "optional: connotation, age group, irony, or when not to use it"
    }
  ],
  "replyAngles": [
    {
      "label": "short name for the angle",
      "text": "a ready-to-send reply in the community's natural register",
      "whyItWorks": "why this reply fits the vibe and avoids looking like an outsider or a bot"
    }
  ]
}`;

/**
 * Build the prompt for decoding a foreign-language post: mood, subtext, slang,
 * and 2–3 culturally safe reply angles. Explanations use the reader's native
 * language; replied text stays in the community's natural language.
 */
export function buildVibeCheckPrompts(input: VibeCheckInput): {
  system: string;
  user: string;
} {
  const parsed = vibeCheckInputSchema.parse(input);
  const platform = getPlatformById(parsed.targetPlatform);

  const system = [
    "You are TransCreate Copilot's cultural decoder.",
    "You read a post the way a long-time member of the target community reads it: mood, status, inside jokes, passive aggression, hesitation, and what is deliberately not said.",
    "You explain the reading in the user's native language, but any suggested reply must sound native to the community, not like a translated sentence.",
    "You never flatten irony into literal meaning and never invent context that is not supported by the text.",
    "Return strict JSON only. Do not wrap it in a code fence. Do not add commentary.",
  ].join(" ");

  const user = [
    `TASK: Decode the following ${platform.name} text for a reader whose native language is ${parsed.nativeLang}.`,
    `Write vibe, subtext, and slang meanings in ${parsed.nativeLang}. Write replyAngles[].text in the language and register a real ${platform.name} member would use (normally English), and keep whyItWorks in ${parsed.nativeLang}.`,
    "",
    renderPlatformContext(platform),
    "",
    "Reply length and layout limits (the reply must be publishable as-is):",
    renderPlatformLengthLimits(platform.id),
    "",
    "WHAT TO PRODUCE:",
    "- vibe: the emotional temperature and social mood, not a summary of the topic.",
    "- subtext: what is being communicated between the lines. Call out sarcasm, status moves, defensiveness, genuine curiosity, or a hidden ask.",
    "- slangAndSubtext: decode every slang term, abbreviation, meme reference, or culturally loaded phrase that a non-native reader would miss. Include an empty array only if there are truly none.",
    "- replyAngles: exactly 2 or 3 distinct, natural replies. One should be low-risk and friendly; the others may be playful, curious, or mildly contrarian. Never use the banned AI / marketing phrases above. Never sound like a brand account.",
    "",
    "FOREIGN TEXT:",
    "<<<TEXT",
    parsed.foreignText,
    "TEXT",
    "",
    RESPONSE_CONTRACT,
  ].join("\n");

  return { system, user };
}
