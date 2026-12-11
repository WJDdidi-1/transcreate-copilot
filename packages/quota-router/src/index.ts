export {
  ANTIGRAVITY_DRAFTING_MODEL,
  createSafeDefaultSnapshot,
  DRAFTING_POLICY,
  ESTIMATED_DRAFTING_USAGE,
  ESTIMATED_USAGE,
  SAFE_DEFAULT_USAGE,
  SESSION_DRAFTING_MODEL,
  THRESHOLDS,
  TIER_POLICIES,
  ZERO_USAGE,
} from "./config.js";
export type { TierPolicy } from "./config.js";

export {
  geminiUsage,
  hydrogenUsage,
  isAntigravityAvailable,
  isAntigravityExhausted,
  isGeminiDraftingAvailable,
  isHydrogenDraftingAvailable,
  isOpencodeTappedOut,
  isSessionGeminiAvailable,
  isZcodeBurstEligible,
  isZcodeWeeklyProtected,
  route,
  routePostDrafting,
} from "./router.js";

export {
  findRepoRoot,
  formatAge,
  loadQuotaSnapshot,
  resolveOrcaPaths,
  writeQuotaSnapshot,
} from "./snapshot.js";
export type { OrcaPaths, SnapshotLoadResult } from "./snapshot.js";

export { appendUsageRecord, readUsageLog } from "./usage-log.js";

export {
  draftingModelSchema,
  platformUsageSchema,
  quotaPlatformIdSchema,
  quotaSnapshotSchema,
  routeModelSchema,
  taskIntentSchema,
  taskTierSchema,
  usageWindowSchema,
} from "./types.js";
export type {
  DraftingDecision,
  DraftingModel,
  PlatformUsage,
  QuotaFacts,
  QuotaPlatformId,
  QuotaSnapshot,
  RouteDecision,
  RouteModel,
  RouteOptions,
  TaskIntent,
  TaskTier,
  UsageLogRecord,
  UsageWindow,
} from "./types.js";

export { main } from "./cli.js";
