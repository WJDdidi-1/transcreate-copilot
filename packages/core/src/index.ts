export {
  extractHostname,
  getPlatformById,
  getPlatformLengthLimits,
  hostMatchesPattern,
  platformIdSchema,
  platformLengthLimits,
  platformRuleListSchema,
  platformRuleSchema,
  platformRules,
  productHuntRule,
  redditRule,
  renderPlatformLengthLimits,
  resolvePlatform,
  resolvePlatformFromUrl,
  xRule,
} from "./platforms";
export type { PlatformId, PlatformLengthLimit, PlatformRule } from "./platforms";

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

export {
  buildTranscreateSuperPrompt,
  buildVibeCheckSuperPrompt,
  buildWebAiUrl,
  DEFAULT_WEB_AI_TARGET,
  getWebAiTarget,
  isWebAiTargetId,
  MAX_WEB_AI_QUERY_LENGTH,
  WEB_AI_TARGETS,
} from "./prompts/superPrompt";
export type {
  SuperPrompt,
  SuperPromptKind,
  WebAiTarget,
  WebAiTargetId,
  WebAiUrl,
} from "./prompts/superPrompt";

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

export {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_OLLAMA_TIMEOUT_MS,
  listOllamaModels,
  ollamaTagsUrl,
} from "./client/ollama";
export type {
  ListOllamaModelsOptions,
  OllamaModel,
  OllamaModelList,
} from "./client/ollama";

export {
  checkBrowserAiAvailability,
  DEFAULT_BROWSER_AI_TIMEOUT_MS,
  getBrowserAiModel,
  transcreateWithBrowserAi,
  vibeCheckWithBrowserAi,
} from "./client/browserAi";
export type {
  BrowserAiAvailability,
  BrowserAiCreateOptions,
  BrowserAiFailure,
  BrowserAiFailureCode,
  BrowserAiModelApi,
  BrowserAiResult,
  BrowserAiSession,
  BrowserAiStatus,
} from "./client/browserAi";
