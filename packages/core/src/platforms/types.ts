import { z } from "zod";

export const platformIdSchema = z.enum([
  "reddit",
  "x",
  "hackernews",
  "producthunt",
  "devto",
]);

export type PlatformId = z.infer<typeof platformIdSchema>;

/**
 * A declarative description of one target community.
 *
 * Rules are data, not prompts: the prompt pipeline renders them verbatim so that
 * adding a community is a matter of adding a rule file, not rewriting prompts.
 */
export const platformRuleSchema = z.object({
  id: platformIdSchema,
  name: z.string().min(1),
  /** Hostnames owned by the platform. Subdomains are matched implicitly. */
  hostPatterns: z.array(z.string().min(1)).min(1),
  /** Unwritten social rules: what earns trust and what reads as outsider behavior. */
  communityCulture: z.array(z.string().min(1)).min(1),
  /** High-frequency AI marketing clichés that must never survive transcreation. */
  bannedAiPhrases: z.array(z.string().min(1)).min(1),
  /** Recommended narrative shape and formatting rhythm. */
  structureGuidelines: z.array(z.string().min(1)).min(1),
  /** Concrete behaviors that attract downvotes, reports, or bans. */
  redFlags: z.array(z.string().min(1)).min(1),
});

export type PlatformRule = z.infer<typeof platformRuleSchema>;

export const platformRuleListSchema = z.array(platformRuleSchema);
