import { z } from "zod";

export const platformIdSchema = z.enum([
  "reddit",
  "x",
  "hackernews",
  "producthunt",
  "devto",
]);

export type PlatformId = z.infer<typeof platformIdSchema>;

export const postTypeSchema = z.enum(["launch", "build_in_public", "ask_feedback", "reply"]);

export type PostType = z.infer<typeof postTypeSchema>;

export const issueSeveritySchema = z.enum(["critical", "warning", "info"]);

export type IssueSeverity = z.infer<typeof issueSeveritySchema>;

export const ruleKindSchema = z.enum(["platform-requirement", "house-style"]);

export type RuleKind = z.infer<typeof ruleKindSchema>;

export const ruleAttributionSchema = z.object({
  ruleId: z.string().min(1),
  /** `platform-requirement` restates a published platform rule; `house-style` is TransCreate's own editorial choice. */
  kind: ruleKindSchema,
  sourceTitle: z.string().min(1),
  sourceUrl: z.string().url(),
  /** ISO date (YYYY-MM-DD) the source was last checked. */
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Rulebook/release version that ships this rule, so a result can be reproduced from a tag. */
  ruleVersion: z.string().min(1),
});

export type RuleAttribution = z.infer<typeof ruleAttributionSchema>;

export const rulebookInfoSchema = z.object({
  version: z.string().min(1),
  reviewedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  docUrl: z.string().url(),
});

export type RulebookInfo = z.infer<typeof rulebookInfoSchema>;

export const auditIssueSchema = z.object({
  ruleId: z.string().min(1),
  severity: issueSeveritySchema,
  message: z.string().min(1),
  excerpt: z.string(),
  index: z.number().int().min(0),
  suggestion: z.string().min(1),
  /** True when the match sits inside a quoted, inline-code, or blockquote example. */
  quoted: z.boolean().optional(),
  /** Source and classification for this rule: platform requirement vs house style. */
  attribution: ruleAttributionSchema,
});

export type AuditIssue = z.infer<typeof auditIssueSchema>;

export const auditResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  pass: z.boolean(),
  issues: z.array(auditIssueSchema),
  summary: z.string().min(1),
  rulebook: rulebookInfoSchema,
});

export type AuditResult = z.infer<typeof auditResultSchema>;

export const auditInputSchema = z.object({
  text: z
    .string()
    .min(1, "text must not be empty")
    .max(120_000, "text is too long to audit (120,000 characters maximum)"),
  platform: platformIdSchema,
});

export type AuditInput = z.infer<typeof auditInputSchema>;

export const playbookInputSchema = z.object({
  platform: platformIdSchema,
  postType: postTypeSchema,
});

export type PlaybookInput = z.infer<typeof playbookInputSchema>;

export const playbookRuleConstraintSchema = z.object({
  /** The same id that `audit_social_post` reports when the rule fails. */
  ruleId: z.string().min(1),
  section: z.enum(["narrativeStructure", "formattingRhythm", "communityTaboos"]),
  text: z.string().min(1),
  attribution: ruleAttributionSchema,
});

export type PlaybookRuleConstraint = z.infer<typeof playbookRuleConstraintSchema>;

export const playbookSchema = z.object({
  platform: platformIdSchema,
  platformName: z.string().min(1),
  postType: postTypeSchema,
  narrativeStructure: z.array(z.string().min(1)).min(3),
  formattingRhythm: z.array(z.string().min(1)).min(3),
  communityTaboos: z.array(z.string().min(1)).min(3),
  /** Constraints that also exist as audit rules, carrying the shared rule id. */
  ruleConstraints: z.array(playbookRuleConstraintSchema),
  hooks: z.array(z.string().min(1)).length(5),
  notes: z.array(z.string().min(1)),
});

export type Playbook = z.infer<typeof playbookSchema>;

export const vibeInputSchema = z.object({
  foreignText: z
    .string()
    .min(1, "foreignText must not be empty")
    .max(120_000, "foreignText is too long (120,000 characters maximum)"),
  platform: platformIdSchema,
});

export type VibeInput = z.infer<typeof vibeInputSchema>;

export const slangHitSchema = z.object({
  term: z.string().min(1),
  meaning: z.string().min(1),
  nuance: z.string().min(1),
  kind: z.enum(["slang", "abbreviation", "sarcasm", "status", "culture"]),
  occurrences: z.number().int().min(1),
});

export type SlangHit = z.infer<typeof slangHitSchema>;

export const sarcasmHitSchema = z.object({
  marker: z.string().min(1),
  reading: z.string().min(1),
  caution: z.string().min(1),
});

export type SarcasmHit = z.infer<typeof sarcasmHitSchema>;

export const replyAngleSchema = z.object({
  label: z.string().min(1),
  stance: z.enum(["low-risk", "curious", "contrarian"]),
  text: z.string().min(1),
  whyItWorks: z.string().min(1),
  fillIn: z.string().min(1),
});

export type ReplyAngle = z.infer<typeof replyAngleSchema>;

export const objectionSchema = z.object({
  /** Stable slug for the technical assumption being challenged. */
  id: z.string().min(1),
  /** The excerpt that carries the objection. */
  quote: z.string().min(1),
  /** What the writer assumes is wrong with the product, stated plainly. */
  premise: z.string().min(1),
  /** What a useful reply must address before anything else. */
  replyHint: z.string().min(1),
});

export type Objection = z.infer<typeof objectionSchema>;

export const vibeResultSchema = z.object({
  platform: platformIdSchema,
  platformName: z.string().min(1),
  vibe: z.string().min(1),
  vibeSignals: z.array(z.string().min(1)),
  subtext: z.string().min(1),
  subtextSignals: z.array(z.string().min(1)),
  slang: z.array(slangHitSchema),
  sarcasm: z.array(sarcasmHitSchema),
  objections: z.array(objectionSchema),
  culturalCues: z.array(z.string().min(1)),
  replyAngles: z.array(replyAngleSchema).length(3),
  cautions: z.array(z.string().min(1)),
  framework: z.array(z.string().min(1)).min(5),
});

export type VibeResult = z.infer<typeof vibeResultSchema>;

const boundedText = z.string().trim().max(2_000);

export const voiceStyleSchema = z.object({
  tone: z.string().trim().min(1).max(200),
  sentenceLength: z.enum(["short", "medium", "long"]).default("short"),
  humor: z.string().trim().max(300).default("dry, light, never at a reader's expense"),
  do: z.array(boundedText.min(1)).max(20).default([]),
  avoid: z.array(boundedText.min(1)).max(20).default([]),
});

export const personaSchema = z.object({
  productBackground: z.string().trim().max(4_000).default(""),
  techStack: z.array(boundedText.min(1)).max(40).default([]),
  audience: z.string().trim().max(1_000).default(""),
  voice: voiceStyleSchema.default({
    tone: "direct, plain, first person",
    sentenceLength: "short",
    humor: "dry, light, never at a reader's expense",
    do: [],
    avoid: [],
  }),
  hardConstraints: z.array(boundedText.min(1)).max(20).default([]),
  links: z
    .object({
      website: z.string().url().or(z.literal("")).default(""),
      github: z.string().url().or(z.literal("")).default(""),
      x: z.string().url().or(z.literal("")).default(""),
    })
    .default({ website: "", github: "", x: "" }),
});

export type CreatorPersona = z.infer<typeof personaSchema>;

export const voiceStylePatchSchema = z.object({
  tone: z.string().trim().min(1).max(200).optional(),
  sentenceLength: z.enum(["short", "medium", "long"]).optional(),
  humor: z.string().trim().max(300).optional(),
  do: z.array(boundedText.min(1)).max(20).optional(),
  avoid: z.array(boundedText.min(1)).max(20).optional(),
});

export const personaPatchSchema = z.object({
  productBackground: z.string().trim().max(4_000).optional(),
  techStack: z.array(boundedText.min(1)).max(40).optional(),
  audience: z.string().trim().max(1_000).optional(),
  voice: voiceStylePatchSchema.optional(),
  hardConstraints: z.array(boundedText.min(1)).max(20).optional(),
  links: z
    .object({
      website: z.string().url().or(z.literal("")).optional(),
      github: z.string().url().or(z.literal("")).optional(),
      x: z.string().url().or(z.literal("")).optional(),
    })
    .optional(),
});

export type PersonaPatch = z.infer<typeof personaPatchSchema>;

export const personaInputSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("get") }),
  z.object({ operation: z.literal("set"), persona: personaSchema }),
  z.object({ operation: z.literal("merge"), patch: personaPatchSchema }),
]);

export type PersonaInput = z.infer<typeof personaInputSchema>;

/**
 * Schema advertised through `tools/list`. The MCP SDK serialises a zod object into JSON Schema,
 * but a discriminated union normalises to an empty object and hides every parameter from clients.
 * This flat object carries the real fields; `manageCreatorPersona` still validates the exact
 * get/set/merge contract with `personaInputSchema` before touching the file.
 */
export const personaToolInputSchema = z.object({
  operation: z
    .enum(["get", "set", "merge"])
    .describe("get reads the persona, set replaces it, merge deep-merges a patch into it."),
  persona: personaSchema
    .optional()
    .describe("Required for set: the full CreatorPersona to store."),
  patch: personaPatchSchema
    .optional()
    .describe("Required for merge: persona fields to deep-merge into the current file."),
});

export const personaResultSchema = z.object({
  operation: z.enum(["get", "set", "merge"]),
  path: z.string().min(1),
  created: z.boolean(),
  persona: personaSchema,
});

export type PersonaResult = z.infer<typeof personaResultSchema>;
