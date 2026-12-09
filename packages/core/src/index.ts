export {
  extractHostname,
  getPlatformById,
  hostMatchesPattern,
  platformIdSchema,
  platformRuleListSchema,
  platformRuleSchema,
  platformRules,
  productHuntRule,
  redditRule,
  resolvePlatform,
  resolvePlatformFromUrl,
  xRule,
} from "./platforms";
export type { PlatformId, PlatformRule } from "./platforms";

export {
  buildTranscreatePrompts,
  detectedAiClicheSchema,
  formatRuleList,
  TONE_GUIDANCE,
  transcreateInputSchema,
  transcreateResponseSchema,
  transcreateToneSchema,
  transcreateVariantSchema,
} from "./prompts/transcreate";
export type {
  DetectedAiCliche,
  TranscreateInput,
  TranscreateResponse,
  TranscreateTone,
  TranscreateVariant,
} from "./prompts/transcreate";

export {
  buildVibeCheckPrompts,
  replyAngleSchema,
  slangEntrySchema,
  vibeCheckInputSchema,
  vibeCheckResponseSchema,
} from "./prompts/vibeCheck";
export type {
  ReplyAngle,
  SlangEntry,
  VibeCheckInput,
  VibeCheckResponse,
} from "./prompts/vibeCheck";

export { extractJson, parseModelJson } from "./client/json";
export type { JsonExtractionResult, ModelJsonError, ModelJsonResult } from "./client/json";

export {
  callTranscreate,
  callVibeCheck,
  chatCompletionsUrl,
  DEFAULT_TIMEOUT_MS,
  testConnection,
} from "./client/llm";
export type {
  ConnectionTestResult,
  LlmConfig,
  LlmError,
  LlmErrorKind,
  LlmResult,
} from "./client/llm";
