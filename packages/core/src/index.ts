export {
  BASE_BANNED_AI_PHRASES,
  DEFAULT_QUICK_PLATFORM,
  devToRule,
  extractHostname,
  getPlatformById,
  getPlatformLengthLimits,
  hackerNewsRule,
  hostMatchesPattern,
  isPlatformId,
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
  resolveQuickPlatformId,
  withBasePhrases,
  xRule,
} from "./platforms/index.js";
export type { PlatformId, PlatformLengthLimit, PlatformRule } from "./platforms/index.js";

export {
  buildTranscreatePrompts,
  detectedAiClicheSchema,
  formatRuleList,
  TONE_GUIDANCE,
  transcreateInputSchema,
  transcreateResponseSchema,
  transcreateToneSchema,
  transcreateVariantSchema,
} from "./prompts/transcreate.js";export type {
  DetectedAiCliche,
  TranscreateInput,
  TranscreateResponse,
  TranscreateTone,
  TranscreateVariant,
} from "./prompts/transcreate.js";

export {
  ALL_BANNED_PHRASES,
  REGISTER_GUIDANCE,
  renderWritingVoiceGuidance,
  scanBannedPhrases,
  WEAK_VERB_SUBSTITUTIONS,
  WRITING_VOICE_BANNED_PHRASES,
  WRITING_VOICE_STRUCTURE_NOTES,
  WRITING_VOICE_TONE_GUIDANCE,
} from "./prompts/writing-voice.js";export type { BannedPhraseHit } from "./prompts/writing-voice.js";

export {
  findIllustrativeRanges,
  isInIllustrativeRange,
} from "./quality/illustrative.js";
export type { IllustrativeRange } from "./quality/illustrative.js";

export {
  buildVibeCheckPrompts,
  replyAngleSchema,
  slangEntrySchema,
  vibeCheckInputSchema,
  vibeCheckResponseSchema,
} from "./prompts/vibeCheck.js";
export type {
  ReplyAngle,
  SlangEntry,
  VibeCheckInput,
  VibeCheckResponse,
} from "./prompts/vibeCheck.js";

export {
  buildRewritePrompts,
  rewriteInputSchema,
  rewriteResponseSchema,
  rewriteVariantSchema,
} from "./prompts/rewrite.js";
export type { RewriteInput, RewriteResponse, RewriteVariant } from "./prompts/rewrite.js";

export { buildCompactRewritePrompt } from "./prompts/compact.js";
export type { CompactRewritePrompt } from "./prompts/compact.js";

export { GARBLED_OUTPUT_NOTICE, isGarbledOutput } from "./quality/garbled.js";

export {
  DEFAULT_LANGUAGE,
  DEFAULT_UI_LANGUAGE,
  LANGUAGES,
  LANGUAGE_CODES,
  UI_LANGUAGES,
  UI_LANGUAGE_CODES,
  detectLanguage,
  detectUiLanguage,
  detectUiLanguageFromPreferences,
  dictionaries,
  en,
  getLanguage,
  getUiLanguage,
  isLanguageCode,
  isMessageKey,
  isUiLanguageCode,
  isUiLanguagePreference,
  languageDirection,
  languageEnglishName,
  languageNativeName,
  resolveNativeLanguage,
  resolveUiLanguage,
  translate,
} from "./i18n/index.js";
export type {
  Language,
  LanguageCode,
  MessageDictionary,
  MessageKey,
  TranslateParams,
  UiLanguage,
  UiLanguageCode,
  UiLanguagePreference,
} from "./i18n/index.js";

export { extractJson, parseModelJson } from "./client/json.js";
export type { JsonExtractionResult, ModelJsonError, ModelJsonResult } from "./client/json.js";

export {
  callRewrite,
  callTranscreate,
  callVibeCheck,
  chatCompletionsUrl,
  DEFAULT_TIMEOUT_MS,
  testConnection,
} from "./client/llm.js";
export type {
  ConnectionTestResult,
  LlmConfig,
  LlmError,
  LlmErrorKind,
  LlmResult,
} from "./client/llm.js";

export {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_OLLAMA_TIMEOUT_MS,
  listOllamaModels,
  ollamaTagsUrl,
} from "./client/ollama.js";
export type {
  ListOllamaModelsOptions,
  OllamaModel,
  OllamaModelList,
} from "./client/ollama.js";

export {
  checkBrowserAiAvailability,
  DEFAULT_BROWSER_AI_TIMEOUT_MS,
  getBrowserAiModel,
  rewriteWithBrowserAi,
  transcreateWithBrowserAi,
  vibeCheckWithBrowserAi,
} from "./client/browserAi.js";
export type {
  BrowserAiAvailability,
  BrowserAiCreateOptions,
  BrowserAiFailure,
  BrowserAiFailureCode,
  BrowserAiModelApi,
  BrowserAiResult,
  BrowserAiSession,
  BrowserAiStatus,
} from "./client/browserAi.js";
