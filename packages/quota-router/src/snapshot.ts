import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createSafeDefaultSnapshot, THRESHOLDS } from "./config.js";
import { quotaSnapshotSchema } from "./types.js";
import type { QuotaSnapshot } from "./types.js";

export interface OrcaPaths {
  root: string;
  orcaDir: string;
  statePath: string;
  usageLogPath: string;
}

/** Walk up from `start` until the pnpm workspace root is found. */
export function findRepoRoot(start: string = process.cwd()): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return resolve(start);
    }
    current = parent;
  }
}

/** Resolve `.orca` paths, honoring env overrides used by scripts and tests. */
export function resolveOrcaPaths(start: string = process.cwd()): OrcaPaths {
  const root = findRepoRoot(start);
  const orcaDir = join(root, ".orca");
  return {
    root,
    orcaDir,
    statePath: process.env.ORCA_QUOTA_STATE_PATH ?? join(orcaDir, "quota-state.json"),
    usageLogPath: process.env.ORCA_USAGE_LOG_PATH ?? join(orcaDir, "usage-log.jsonl"),
  };
}

export interface SnapshotLoadResult {
  snapshot: QuotaSnapshot;
  /** Where the numbers came from. */
  source: "file" | "safe-defaults";
  /** True when the file was missing, unreadable, invalid, or older than the staleness window. */
  stale: boolean;
  ageMs?: number;
  warning?: string;
}

/**
 * Read the local quota snapshot. Missing, corrupt, or stale state falls back to
 * conservative safe defaults rather than assuming unused quota.
 */
export function loadQuotaSnapshot(
  statePath: string = resolveOrcaPaths().statePath,
  now: Date = new Date(),
): SnapshotLoadResult {
  if (!existsSync(statePath)) {
    return {
      snapshot: createSafeDefaultSnapshot(now),
      source: "safe-defaults",
      stale: true,
      warning: `No quota snapshot at ${statePath}; using safe defaults.`,
    };
  }

  let raw: string;
  try {
    raw = readFileSync(statePath, "utf8");
  } catch (error) {
    return {
      snapshot: createSafeDefaultSnapshot(now),
      source: "safe-defaults",
      stale: true,
      warning: `Cannot read ${statePath}: ${describeError(error)}; using safe defaults.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      snapshot: createSafeDefaultSnapshot(now),
      source: "safe-defaults",
      stale: true,
      warning: `Invalid JSON in ${statePath}: ${describeError(error)}; using safe defaults.`,
    };
  }

  const result = quotaSnapshotSchema.safeParse(parsed);
  if (!result.success) {
    return {
      snapshot: createSafeDefaultSnapshot(now),
      source: "safe-defaults",
      stale: true,
      warning: `Invalid quota snapshot shape in ${statePath}; using safe defaults.`,
    };
  }

  const timestamp = Date.parse(result.data.updatedAt);
  const ageMs = now.getTime() - timestamp;
  const clockSkewMs = 5 * 60 * 1000;
  const stale = !Number.isFinite(ageMs) || ageMs > THRESHOLDS.stalenessMs || ageMs < -clockSkewMs;

  if (stale) {
    return {
      snapshot: createSafeDefaultSnapshot(now),
      source: "safe-defaults",
      stale: true,
      ageMs,
      warning: `Quota snapshot is stale (${formatAge(ageMs)} old); using safe defaults instead of old numbers.`,
    };
  }

  return {
    snapshot: result.data,
    source: "file",
    stale: false,
    ageMs,
  };
}

/** Write the snapshot with a fresh timestamp; creates `.orca` if needed. */
export function writeQuotaSnapshot(
  snapshot: QuotaSnapshot,
  statePath: string = resolveOrcaPaths().statePath,
): QuotaSnapshot {
  mkdirSync(dirname(statePath), { recursive: true });
  const withTimestamp: QuotaSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(statePath, `${JSON.stringify(withTimestamp, null, 2)}\n`, "utf8");
  return withTimestamp;
}

export function formatAge(ageMs: number | undefined): string {
  if (ageMs === undefined || !Number.isFinite(ageMs)) {
    return "unknown";
  }
  if (ageMs < 0) {
    return "in the future";
  }
  const minutes = Math.floor(ageMs / 60_000);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    return `${hours}h`;
  }
  return `${Math.floor(hours / 24)}d`;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
