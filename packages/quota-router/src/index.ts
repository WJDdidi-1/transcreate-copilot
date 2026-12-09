export {
  createSafeDefaultSnapshot,
  ESTIMATED_USAGE,
  SAFE_DEFAULT_USAGE,
  THRESHOLDS,
  TIER_POLICIES,
  ZERO_USAGE,
} from "./config.js";
export type { TierPolicy } from "./config.js";

export {
  isAntigravityAvailable,
  isAntigravityExhausted,
  isOpencodeTappedOut,
  isZcodeBurstEligible,
  isZcodeWeeklyProtected,
  route,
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
  platformUsageSchema,
  quotaPlatformIdSchema,
  quotaSnapshotSchema,
  routeModelSchema,
  taskTierSchema,
  usageWindowSchema,
} from "./types.js";
export type {
  PlatformUsage,
  QuotaFacts,
  QuotaPlatformId,
  QuotaSnapshot,
  RouteDecision,
  RouteModel,
  RouteOptions,
  TaskTier,
  UsageLogRecord,
  UsageWindow,
} from "./types.js";

export { main } from "./cli.js";
