import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "../src/cli";
import { quotaSnapshotSchema, type QuotaSnapshot } from "../src";

let tempDir: string;
let statePath: string;
let logPath: string;
let previousState: string | undefined;
let previousLog: string | undefined;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "quota-cli-"));
  statePath = join(tempDir, "quota-state.json");
  logPath = join(tempDir, "usage-log.jsonl");
  previousState = process.env.ORCA_QUOTA_STATE_PATH;
  previousLog = process.env.ORCA_USAGE_LOG_PATH;
  process.env.ORCA_QUOTA_STATE_PATH = statePath;
  process.env.ORCA_USAGE_LOG_PATH = logPath;
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
  if (previousState === undefined) {
    delete process.env.ORCA_QUOTA_STATE_PATH;
  } else {
    process.env.ORCA_QUOTA_STATE_PATH = previousState;
  }
  if (previousLog === undefined) {
    delete process.env.ORCA_USAGE_LOG_PATH;
  } else {
    process.env.ORCA_USAGE_LOG_PATH = previousLog;
  }
  vi.restoreAllMocks();
});

function readState(): QuotaSnapshot {
  return quotaSnapshotSchema.parse(JSON.parse(readFileSync(statePath, "utf8")));
}

describe("quota:update CLI", () => {
  it("writes every full flag set and prints the resulting routes", () => {
    const code = main([
      "update",
      "--opencode-5h",
      "62",
      "--opencode-week",
      "40",
      "--opencode-30d",
      "30",
      "--antigravity-5h",
      "25",
      "--antigravity-week",
      "55",
      "--zcode-5h",
      "30",
      "--zcode-week",
      "80",
    ]);
    expect(code).toBe(0);
    const state = readState();
    expect(state.platforms["opencode-go"]).toEqual({ h5: 62, weekly: 40, d30: 30 });
    expect(state.platforms["antigravity-pro"]).toEqual({ h5: 25, weekly: 55, d30: 50 });
    expect(state.platforms["zcode-max"]).toEqual({ h5: 30, weekly: 80, d30: 50 });
    expect(Number.isNaN(Date.parse(state.updatedAt))).toBe(false);
  });

  it("accepts partial flags and keeps existing values", () => {
    writeFileSync(
      statePath,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        platforms: {
          "opencode-go": { h5: 20, weekly: 21, d30: 22 },
          "antigravity-pro": { h5: 30, weekly: 31, d30: 32 },
          "zcode-max": { h5: 40, weekly: 41, d30: 42 },
        },
      }),
    );
    expect(main(["update", "--opencode-5h=64"])).toBe(0);
    const state = readState();
    expect(state.platforms["opencode-go"]).toEqual({ h5: 64, weekly: 21, d30: 22 });
    expect(state.platforms["zcode-max"]).toEqual({ h5: 40, weekly: 41, d30: 42 });
  });

  it("rejects out-of-range values and unknown flags", () => {
    expect(main(["update", "--opencode-5h", "101"])).toBe(1);
    expect(main(["update", "--nope", "1"])).toBe(1);
  });
});

describe("quota:check CLI", () => {
  it("prints water levels and a route for every tier", () => {
    expect(main(["check"])).toBe(0);
    const output = vi
      .mocked(console.log)
      .mock.calls.map((call) => call.join(" "))
      .join("\n");
    expect(output).toContain("Water levels");
    expect(output).toContain("T1_ROUTINE");
    expect(output).toContain("T2_CREATIVE_REVIEW");
    expect(output).toContain("T3_CRITICAL_FIX");
    expect(output).toContain("STALE");
  });

  it("emits JSON with --json", () => {
    expect(main(["check", "--json"])).toBe(0);
    const output = vi
      .mocked(console.log)
      .mock.calls.map((call) => call.join(" "))
      .join("\n");
    const parsed = JSON.parse(output) as { routes: Array<{ tier: string; decision: string }> };
    expect(parsed.routes).toHaveLength(3);
    expect(parsed.routes.map((entry) => entry.tier)).toEqual([
      "T1_ROUTINE",
      "T2_CREATIVE_REVIEW",
      "T3_CRITICAL_FIX",
    ]);
  });
});

describe("draft CLI", () => {
  it("prints the Gemini 4 Hydrogen route and JSON model id", () => {
    expect(main(["draft", "--json"])).toBe(0);
    const output = vi
      .mocked(console.log)
      .mock.calls.map((call) => call.join(" "))
      .join("\n");
    const parsed = JSON.parse(output) as { intent: string; model: string; pool: string };
    expect(parsed.intent).toBe("post_drafting");
    expect(parsed.model).toBe("antigravity/gemini-4-hydrogen");
    expect(parsed.pool).toBe("antigravity-gemini");
  });

  it("accepts gemini water levels and stores them in the snapshot", () => {
    expect(main(["update", "--gemini-5h", "71"])).toBe(0);
    expect(readState().platforms.gemini).toEqual({ h5: 71, weekly: 50, d30: 50 });
  });

  it("accepts hydrogen water levels and falls back to Argon at the guard", () => {
    expect(main(["update", "--hydrogen-5h", "70"])).toBe(0);
    expect(readState().platforms["antigravity-gemini"]).toEqual({ h5: 70, weekly: 50, d30: 50 });
    vi.mocked(console.log).mockClear();
    expect(main(["draft", "--json"])).toBe(0);
    const output = vi
      .mocked(console.log)
      .mock.calls.map((call) => call.join(" "))
      .join("\n");
    const parsed = JSON.parse(output) as { model: string; degradedFrom: string };
    expect(parsed.model).toBe("opencode-go/gemini-4-argon");
    expect(parsed.degradedFrom).toBe("antigravity-gemini");
  });
});

describe("gate CLI", () => {
  it("exits 0 when Antigravity Pro is under 70% and eligible for review", () => {
    writeFileSync(
      statePath,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        platforms: {
          "opencode-go": { h5: 10, weekly: 10, d30: 10 },
          "antigravity-pro": { h5: 20, weekly: 30, d30: 30 },
          "zcode-max": { h5: 10, weekly: 10, d30: 10 },
        },
      }),
    );
    expect(main(["gate", "--json"])).toBe(0);
    const output = vi
      .mocked(console.log)
      .mock.calls.map((call) => call.join(" "))
      .join("\n");
    expect(output).toContain('"model": "antigravity-pro"');
    expect(output).toContain('"handoff": true');
  });

  it("exits 3 with local-static-fallback on quota pressure", () => {
    writeFileSync(
      statePath,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        platforms: {
          "opencode-go": { h5: 10, weekly: 10, d30: 10 },
          "antigravity-pro": { h5: 70, weekly: 30, d30: 30 },
          "zcode-max": { h5: 10, weekly: 10, d30: 10 },
        },
      }),
    );
    expect(main(["gate", "--json"])).toBe(3);
    const output = vi
      .mocked(console.log)
      .mock.calls.map((call) => call.join(" "))
      .join("\n");
    expect(output).toContain('"model": "local-static-fallback"');
  });
});
