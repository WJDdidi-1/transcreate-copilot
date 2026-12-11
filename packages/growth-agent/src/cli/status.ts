import { describeMissingCredentials, loadGrowthConfig } from "../env.js";
import { requestJson } from "../http.js";
import type { FetchLike, GrowthConfig } from "../types.js";

/**
 * `pnpm growth:status` — report per-platform configuration and connectivity.
 *
 * Rules:
 * - Never print a credential value; only variable names and HTTP status.
 * - A missing key is a normal "not configured" line, not a failure.
 * - Exit non-zero only when a configured platform cannot be reached or the
 *   remote rejects the credentials (hard failure).
 */

export type Connectivity = "ok" | "failed" | "skipped" | "config-only";

export interface PlatformStatus {
  platform: string;
  configured: boolean;
  missing: string[];
  connectivity: Connectivity;
  detail: string;
}

export interface StatusReport {
  dryRun: boolean;
  autoReply: boolean;
  /** False only on a hard connectivity/auth failure for a configured platform. */
  ok: boolean;
  platforms: PlatformStatus[];
}

export interface StatusOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
}

const DEVTO_API = "https://dev.to/api";

function statusFor(
  platform: string,
  missing: string[],
  detail: string,
): PlatformStatus {
  return {
    platform,
    configured: missing.length === 0,
    missing,
    connectivity: missing.length === 0 ? "config-only" : "skipped",
    detail: missing.length === 0 ? detail : `Not configured: set ${missing.join(", ")}.`,
  };
}

async function checkDevto(
  config: GrowthConfig,
  missing: string[],
  fetchImpl: FetchLike,
): Promise<PlatformStatus> {
  if (missing.length > 0) {
    return statusFor("devto", missing, "");
  }
  const outcome = await requestJson<{ username?: string; name?: string }>(
    fetchImpl,
    `${DEVTO_API}/users/me`,
    { method: "GET", headers: { "api-key": config.devto.apiKey } },
  );
  if (!outcome.ok) {
    return {
      platform: "devto",
      configured: true,
      missing: [],
      connectivity: "failed",
      detail: `GET /api/users/me failed: ${outcome.error?.message ?? "unknown error"}`,
    };
  }
  return {
    platform: "devto",
    configured: true,
    missing: [],
    connectivity: "ok",
    detail: `GET /api/users/me ok${outcome.data?.username ? ` (user @${outcome.data.username})` : ""}.`,
  };
}

async function checkBluesky(
  config: GrowthConfig,
  missing: string[],
  fetchImpl: FetchLike,
): Promise<PlatformStatus> {
  if (missing.length > 0) {
    return statusFor("bluesky", missing, "");
  }
  const service = (config.bluesky.service ?? "https://bsky.social").replace(/\/+$/, "");
  const outcome = await requestJson<{ handle?: string; did?: string }>(
    fetchImpl,
    `${service}/xrpc/com.atproto.server.createSession`,
    {
      method: "POST",
      body: JSON.stringify({
        identifier: config.bluesky.handle,
        password: config.bluesky.appPassword,
      }),
    },
  );
  if (!outcome.ok) {
    return {
      platform: "bluesky",
      configured: true,
      missing: [],
      connectivity: "failed",
      detail: `com.atproto.server.createSession failed: ${outcome.error?.message ?? "unknown error"}`,
    };
  }
  return {
    platform: "bluesky",
    configured: true,
    missing: [],
    connectivity: "ok",
    detail: `com.atproto.server.createSession ok${outcome.data?.handle ? ` (@${outcome.data.handle})` : ""}.`,
  };
}

/** Build the report from an env bag; safe to call without touching the network when nothing is set. */
export async function collectStatus(options: StatusOptions = {}): Promise<StatusReport> {
  const config = loadGrowthConfig(options.env ?? process.env);
  const fetchImpl = options.fetchImpl ?? fetch;
  const missing = describeMissingCredentials(config);

  const platforms: PlatformStatus[] = [
    await checkDevto(config, missing.devto, fetchImpl),
    await checkBluesky(config, missing.bluesky, fetchImpl),
    statusFor(
      "x",
      missing.x,
      "Config only: X posting and mention polling are exercised by growth:poll, not probed here.",
    ),
    statusFor(
      "reddit",
      missing.reddit,
      "Config only: Reddit OAuth and comment polling are exercised by growth:poll, not probed here.",
    ),
    statusFor(
      "github",
      missing.github,
      "Config only: GitHub issue writes are exercised by growth:poll, not probed here.",
    ),
  ];

  return {
    dryRun: config.dryRun,
    autoReply: config.autoReply,
    ok: platforms.every((platform) => platform.connectivity !== "failed"),
    platforms,
  };
}

export interface RunStatusDeps extends StatusOptions {
  log?: (line: string) => void;
}

/** CLI entry. Returns 0 for a normal report and 1 only on a hard failure. */
export async function runStatus(
  argv: readonly string[] = process.argv.slice(2),
  deps: RunStatusDeps = {},
): Promise<number> {
  const report = await collectStatus(deps);
  const log = deps.log ?? ((line: string) => console.log(line));

  if (argv.includes("--json")) {
    log(JSON.stringify(report, null, 2));
    return report.ok ? 0 : 1;
  }

  log(`DRY_RUN=${report.dryRun} AUTO_REPLY=${report.autoReply}`);
  log("");
  log("Growth connector status:");
  for (const platform of report.platforms) {
    const state = platform.configured ? "configured" : "not configured";
    log(`  ${platform.platform.padEnd(9)} ${state.padEnd(15)} ${platform.connectivity.padEnd(12)} ${platform.detail}`);
  }
  return report.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
  runStatus()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
