#!/usr/bin/env node
import {
  createSafeDefaultSnapshot,
  DRAFTING_POLICY,
  SAFE_DEFAULT_USAGE,
  TIER_POLICIES,
  THRESHOLDS,
} from "./config.js";
import { route, routePostDrafting } from "./router.js";
import {
  formatAge,
  loadQuotaSnapshot,
  resolveOrcaPaths,
  writeQuotaSnapshot,
} from "./snapshot.js";
import {
  quotaSnapshotSchema,
  taskTierSchema,
  type PlatformUsage,
  type QuotaPlatformId,
  type QuotaSnapshot,
  type RouteDecision,
  type TaskTier,
  type UsageWindow,
} from "./types.js";

/** Coding pools shown as water levels; the Gemini drafting pools print separately. */
const PLATFORM_ORDER = ["opencode-go", "antigravity-pro", "zcode-max"] as const satisfies readonly QuotaPlatformId[];

const FLAG_MAP: Record<string, FlagTarget> = {
  "--opencode-5h": ["opencode-go", "h5"],
  "--opencode-week": ["opencode-go", "weekly"],
  "--opencode-30d": ["opencode-go", "d30"],
  "--antigravity-5h": ["antigravity-pro", "h5"],
  "--antigravity-week": ["antigravity-pro", "weekly"],
  "--antigravity-30d": ["antigravity-pro", "d30"],
  "--zcode-5h": ["zcode-max", "h5"],
  "--zcode-week": ["zcode-max", "weekly"],
  "--zcode-30d": ["zcode-max", "d30"],
  "--gemini-5h": ["gemini", "h5"],
  "--gemini-week": ["gemini", "weekly"],
  "--gemini-30d": ["gemini", "d30"],
  "--hydrogen-5h": ["antigravity-gemini", "h5"],
  "--hydrogen-week": ["antigravity-gemini", "weekly"],
  "--hydrogen-30d": ["antigravity-gemini", "d30"],
};

/** Gemini pools are optional drafting quotas tracked alongside the coding pools. */
type FlagTarget = ["gemini" | "antigravity-gemini" | QuotaPlatformId, keyof UsageWindow];

function pct(value: number): string {
  return `${value.toFixed(1)}%`;
}

function parseNumber(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${flag} expects a number between 0 and 100, got "${raw}"`);
  }
  return value;
}

/** Supports `--flag value` and `--flag=value`. */
function parseArgs(argv: readonly string[]): {
  flags: Map<string, string>;
  positional: string[];
} {
  const flags = new Map<string, string>();
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (arg === "--") {
      continue;
    }
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf("=");
    if (equals > 0) {
      flags.set(arg.slice(0, equals), arg.slice(equals + 1));
      continue;
    }
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) {
      flags.set(arg, "true");
      continue;
    }
    flags.set(arg, next);
    index += 1;
  }
  return { flags, positional };
}

function loadForDisplay(): { snapshot: QuotaSnapshot; stale: boolean; source: string } {
  const paths = resolveOrcaPaths();
  const loaded = loadQuotaSnapshot(paths.statePath);
  return {
    snapshot: loaded.snapshot,
    stale: loaded.stale,
    source: loaded.source === "file" ? paths.statePath : "safe defaults",
  };
}

function printWaterLevels(snapshot: QuotaSnapshot, stale: boolean, source: string): void {
  const age = Date.now() - Date.parse(snapshot.updatedAt);
  console.log(`Quota snapshot: ${source}`);
  console.log(
    `Updated: ${snapshot.updatedAt} (${formatAge(age)} ago)${stale ? "  [STALE / SAFE DEFAULTS]" : ""}`,
  );
  console.log("");
  console.log("Water levels (used):");
  console.log("  platform          5h       weekly   30d");
  for (const id of PLATFORM_ORDER) {
    const usage = snapshot.platforms[id];
    console.log(
      `  ${id.padEnd(16)} ${pct(usage.h5).padStart(7)} ${pct(usage.weekly).padStart(8)} ${pct(usage.d30).padStart(7)}`,
    );
  }
  const gemini = snapshot.platforms.gemini;
  if (gemini) {
    console.log(
      `  ${"gemini (argon)".padEnd(16)} ${pct(gemini.h5).padStart(7)} ${pct(gemini.weekly).padStart(8)} ${pct(gemini.d30).padStart(7)}`,
    );
  }
  const hydrogen = snapshot.platforms["antigravity-gemini"];
  if (hydrogen) {
    console.log(
      `  ${"hydrogen".padEnd(16)} ${pct(hydrogen.h5).padStart(7)} ${pct(hydrogen.weekly).padStart(8)} ${pct(hydrogen.d30).padStart(7)}`,
    );
  }
}

function printDraftingRoute(decision: ReturnType<typeof routePostDrafting>): void {
  console.log("");
  console.log("Drafting route:");
  console.log(`  post_drafting        -> ${decision.model} (${decision.alias})`);
  console.log(`    ${decision.reason}`);
}

function printRoutes(decisions: readonly RouteDecision[], asJson: boolean): void {
  if (asJson) {
    console.log(JSON.stringify(decisions, null, 2));
    return;
  }
  console.log("");
  console.log("Recommended routes:");
  for (const decision of decisions) {
    console.log(`  ${decision.tier.padEnd(20)} -> ${decision.decision}`);
    console.log(`    ${decision.reason}`);
    if (decision.facts.protections.length > 0) {
      console.log(`    guards: ${decision.facts.protections.join(" | ")}`);
    }
  }
}

function printPolicies(): void {
  console.log("");
  console.log("Active policy thresholds:");
  console.log(
    `  OpenCode Go: degrade when 5h > ${THRESHOLDS.opencode.degradeH5Above}% or 30d > ${THRESHOLDS.opencode.degradeD30Above}%`,
  );
  console.log(
    `  Antigravity Pro: skip non-blocking review when 5h or weekly >= ${THRESHOLDS.antigravity.skipAtOrAbove}%`,
  );
  console.log(
    `  ZCode Max: weekly protection at >= ${THRESHOLDS.zcode.weeklyProtectionAtOrAbove}%; burst needs weekly < ${THRESHOLDS.zcode.emergencyWeeklyBelow}% and 5h < ${THRESHOLDS.zcode.emergencyH5Below}%`,
  );
  console.log(
    `  Gemini drafting: ${DRAFTING_POLICY.model} while 5h and weekly < ${THRESHOLDS.antigravityGemini.draftingGuardAtOrAbove}%; at or above, fallback ${DRAFTING_POLICY.fallbackChain.join(" -> ")}`,
  );
}

function allRoutes(options: { snapshot?: QuotaSnapshot; appendLog?: boolean }): RouteDecision[] {
  return TIER_POLICIES.map((policy) =>
    route(policy.tier, {
      snapshot: options.snapshot,
      appendLog: options.appendLog,
      review: policy.tier === "T2_CREATIVE_REVIEW" ? "copy" : undefined,
    }),
  );
}

function commandCheck(argv: readonly string[]): number {
  const { flags } = parseArgs(argv);
  const { snapshot, stale, source } = loadForDisplay();
  const drafting = routePostDrafting({ appendLog: false });
  if (flags.has("--json")) {
    console.log(
      JSON.stringify(
        {
          source,
          stale,
          updatedAt: snapshot.updatedAt,
          platforms: snapshot.platforms,
          routes: allRoutes({}),
          drafting,
        },
        null,
        2,
      ),
    );
    return 0;
  }
  printWaterLevels(snapshot, stale, source);
  printPolicies();
  const decisions = allRoutes({});
  printRoutes(decisions, false);
  printDraftingRoute(drafting);
  const protectedFlags = decisions[0]?.facts.protections ?? [];
  if (protectedFlags.length > 0) {
    console.log("");
    console.log("Protection flags:");
    for (const note of protectedFlags) {
      console.log(`  - ${note}`);
    }
  }
  return 0;
}

function commandUpdate(argv: readonly string[]): number {
  const { flags } = parseArgs(argv);
  const paths = resolveOrcaPaths();
  const loaded = loadQuotaSnapshot(paths.statePath);
  const base: QuotaSnapshot =
    loaded.source === "file" ? loaded.snapshot : createSafeDefaultSnapshot();

  const platforms: PlatformUsage = {
    "opencode-go": { ...base.platforms["opencode-go"] },
    "antigravity-pro": { ...base.platforms["antigravity-pro"] },
    "zcode-max": { ...base.platforms["zcode-max"] },
    "antigravity-gemini": {
      ...(base.platforms["antigravity-gemini"] ??
        SAFE_DEFAULT_USAGE["antigravity-gemini"] ?? { h5: 50, weekly: 50, d30: 50 }),
    },
    gemini: {
      ...(base.platforms.gemini ??
        SAFE_DEFAULT_USAGE.gemini ?? { h5: 50, weekly: 50, d30: 50 }),
    },
  };

  let changed = 0;
  for (const [flag, raw] of flags) {
    if (flag === "--json") {
      continue;
    }
    const target = FLAG_MAP[flag];
    if (!target) {
      throw new Error(`Unknown flag ${flag}. Known flags: ${Object.keys(FLAG_MAP).join(", ")}`);
    }
    const [platform, window] = target;
    const value = parseNumber(raw, flag);
    if (platform === "gemini" || platform === "antigravity-gemini") {
      platforms[platform] = {
        ...(platforms[platform] ??
          SAFE_DEFAULT_USAGE[platform] ?? { h5: 50, weekly: 50, d30: 50 }),
        [window]: value,
      };
    } else {
      platforms[platform][window] = value;
    }
    changed += 1;
  }

  const snapshot = writeQuotaSnapshot({ updatedAt: new Date().toISOString(), platforms }, paths.statePath);
  const validated = quotaSnapshotSchema.parse(snapshot);
  console.log(`Updated ${paths.statePath} (${changed} value${changed === 1 ? "" : "s"}; timestamp refreshed).`);
  printWaterLevels(validated, false, paths.statePath);
  printPolicies();
  const decisions = allRoutes({ snapshot: validated, appendLog: true });
  const drafting = routePostDrafting({ snapshot: validated, appendLog: true });
  if (flags.has("--json")) {
    console.log(JSON.stringify({ snapshot: validated, routes: decisions, drafting }, null, 2));
  } else {
    printRoutes(decisions, false);
    printDraftingRoute(drafting);
  }
  return 0;
}

function commandDraft(argv: readonly string[]): number {
  const { flags } = parseArgs(argv);
  const decision = routePostDrafting({ appendLog: !flags.has("--no-log") });
  if (flags.has("--json")) {
    console.log(JSON.stringify(decision, null, 2));
  } else {
    console.log(`${decision.intent}: ${decision.model} (${decision.alias})`);
    console.log(decision.reason);
    if (decision.facts.protections.length > 0) {
      console.log(`guards: ${decision.facts.protections.join(" | ")}`);
    }
  }
  return 0;
}

function commandRoute(argv: readonly string[]): number {
  const { flags } = parseArgs(argv);
  const tierRaw = flags.get("--tier") ?? "T1_ROUTINE";
  const tier = taskTierSchema.safeParse(tierRaw);
  if (!tier.success) {
    throw new Error(`Unknown --tier ${tierRaw}; expected T1_ROUTINE, T2_CREATIVE_REVIEW, or T3_CRITICAL_FIX`);
  }
  const failuresRaw = flags.get("--failures");
  const failures = failuresRaw === undefined ? 0 : Number.parseInt(failuresRaw, 10);
  if (!Number.isFinite(failures) || failures < 0) {
    throw new Error(`--failures expects a non-negative integer, got "${failuresRaw}"`);
  }
  const reviewRaw = flags.get("--review");
  if (reviewRaw !== undefined && reviewRaw !== "copy" && reviewRaw !== "security") {
    throw new Error(`--review expects "copy" or "security", got "${reviewRaw}"`);
  }
  const decision = route(tier.data, {
    consecutiveFailures: failures,
    review: reviewRaw,
    appendLog: !flags.has("--no-log"),
  });
  if (flags.has("--json")) {
    console.log(JSON.stringify(decision, null, 2));
  } else {
    console.log(`${decision.tier}: ${decision.decision}`);
    console.log(decision.reason);
    if (decision.facts.protections.length > 0) {
      console.log(`guards: ${decision.facts.protections.join(" | ")}`);
    }
  }
  return 0;
}

/**
 * Non-interactive gate used by scripts/multi-model-review.sh.
 * Exit 0 = hand off to Antigravity Pro; exit 3 = quota pressure, local fallback.
 */
function commandGate(argv: readonly string[]): number {
  const { flags } = parseArgs(argv);
  const decision = route("T2_CREATIVE_REVIEW", {
    review: "copy",
    appendLog: true,
  });
  const handoff = decision.decision === "antigravity-pro";
  const payload = {
    tier: decision.tier,
    model: decision.decision,
    handoff,
    reason: decision.reason,
    protections: decision.facts.protections,
    estimates: decision.estimates,
    timestamp: decision.timestamp,
  };
  if (flags.has("--json")) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`${handoff ? "handoff" : "local-static-fallback"}: ${decision.reason}`);
  }
  return handoff ? 0 : 3;
}

function usage(): void {
  console.log(`quota-router — quota-aware model scheduler

Usage:
  quota-router check [--json]
  quota-router update [--opencode-5h N] [--opencode-week N] [--opencode-30d N]
                      [--antigravity-5h N] [--antigravity-week N] [--antigravity-30d N]
                      [--zcode-5h N] [--zcode-week N] [--zcode-30d N]
                      [--gemini-5h N] [--gemini-week N] [--gemini-30d N]
                      [--hydrogen-5h N] [--hydrogen-week N] [--hydrogen-30d N] [--json]
  quota-router route --tier T1_ROUTINE|T2_CREATIVE_REVIEW|T3_CRITICAL_FIX
                      [--failures N] [--review copy|security] [--json] [--no-log]
  quota-router draft [--json] [--no-log]   # post_drafting -> antigravity/gemini-4-hydrogen
  quota-router gate [--json]     # exit 0 = Antigravity handoff, exit 3 = local fallback

Safe defaults when no fresh snapshot exists:
  opencode-go 50/50/50, antigravity-pro 70/70/50, zcode-max 60/75/50,
  antigravity-gemini 50/50/50, gemini 50/50/50 (h5/weekly/30d).
  Drafting stays on Gemini 4 Hydrogen while both drafting windows are below 70%;
  at or above 70% it falls back to opencode-go/gemini-4-argon, then to local rules.`);
}

export function main(argv: readonly string[] = process.argv.slice(2)): number {
  const command = argv[0];
  const rest = argv.slice(1);
  try {
    switch (command) {
      case "check":
        return commandCheck(rest);
      case "update":
        return commandUpdate(rest);
      case "route":
        return commandRoute(rest);
      case "draft":
        return commandDraft(rest);
      case "gate":
        return commandGate(rest);
      case "safe-defaults": {
        const snapshot = createSafeDefaultSnapshot();
        console.log(JSON.stringify(snapshot, null, 2));
        return 0;
      }
      case undefined:
      case "--help":
      case "-h":
        usage();
        return 0;
      default:
        console.error(`Unknown command "${command}".\n`);
        usage();
        return 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

// Only execute when run directly, so tests can import main().
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
  process.exitCode = main();
}

export { SAFE_DEFAULT_USAGE };
export type { TaskTier };
