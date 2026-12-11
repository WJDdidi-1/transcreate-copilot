import { describe, expect, it } from "vitest";
import { collectStatus, runStatus } from "../src";
import type { FetchLike } from "../src";

interface MockResponse {
  status?: number;
  body?: unknown;
}

function mockFetch(responses: MockResponse[]): {
  fetchImpl: FetchLike;
  calls: Array<{ url: string; init: RequestInit }>;
} {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let index = 0;
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init: init ?? {} });
    const response = responses[Math.min(index, responses.length - 1)] ?? {};
    index += 1;
    return new Response(JSON.stringify(response.body ?? {}), {
      status: response.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as FetchLike;
  return { fetchImpl, calls };
}

describe("growth:status", () => {
  it("reports every platform as not configured without calling fetch", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const report = await collectStatus({ env: {}, fetchImpl });
    expect(report.ok).toBe(true);
    expect(calls).toHaveLength(0);
    expect(report.platforms.map((platform) => platform.platform)).toEqual([
      "devto",
      "bluesky",
      "x",
      "reddit",
      "github",
    ]);
    for (const platform of report.platforms) {
      expect(platform.configured).toBe(false);
      expect(platform.connectivity).toBe("skipped");
      expect(platform.detail).toContain("Not configured");
    }
    expect(report.platforms.find((platform) => platform.platform === "bluesky")?.missing).toEqual([
      "BLUESKY_HANDLE",
      "BLUESKY_APP_PASSWORD",
    ]);
  });

  it("probes Dev.to and Bluesky and never prints secret values", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { username: "wjd", name: "W" } },
      { body: { handle: "transcreate.bsky.social", did: "did:plc:abc" } },
    ]);
    const env = {
      DEVTO_API_KEY: "dev-secret-value",
      BLUESKY_HANDLE: "transcreate.bsky.social",
      BLUESKY_APP_PASSWORD: "app-secret-value",
      X_API_KEY: "x-secret",
      X_API_SECRET: "x-secret-2",
      X_ACCESS_TOKEN: "x-secret-3",
      X_ACCESS_TOKEN_SECRET: "x-secret-4",
    };
    const lines: string[] = [];
    const code = await runStatus([], {
      env,
      fetchImpl,
      log: (line) => lines.push(line),
    });
    expect(code).toBe(0);
    expect(calls[0]?.url).toBe("https://dev.to/api/users/me");
    expect(calls[1]?.url).toBe("https://bsky.social/xrpc/com.atproto.server.createSession");

    const output = lines.join("\n");
    expect(output).toContain("devto");
    expect(output).toContain("configured");
    expect(output).toContain("GET /api/users/me ok");
    expect(output).toContain("createSession ok");
    expect(output).toContain("config-only");
    expect(output).not.toContain("dev-secret-value");
    expect(output).not.toContain("app-secret-value");
    expect(output).not.toContain("x-secret");
  });

  it("exits non-zero when a configured platform rejects the credentials", async () => {
    const { fetchImpl } = mockFetch([
      { status: 401, body: { error: "unauthorized" } },
      { status: 401, body: { message: "Invalid identifier or password" } },
    ]);
    const code = await runStatus([], {
      env: {
        DEVTO_API_KEY: "bad",
        BLUESKY_HANDLE: "h",
        BLUESKY_APP_PASSWORD: "p",
      },
      fetchImpl,
      log: () => undefined,
    });
    expect(code).toBe(1);
    const report = await collectStatus({
      env: {
        DEVTO_API_KEY: "bad",
        BLUESKY_HANDLE: "h",
        BLUESKY_APP_PASSWORD: "p",
      },
      fetchImpl,
    });
    expect(report.ok).toBe(false);
    expect(report.platforms[0]?.connectivity).toBe("failed");
    expect(report.platforms[1]?.connectivity).toBe("failed");
  });

  it("emits JSON and keeps a missing key non-fatal", async () => {
    const { fetchImpl } = mockFetch([]);
    const lines: string[] = [];
    const code = await runStatus(["--json"], {
      env: {},
      fetchImpl,
      log: (line) => lines.push(line),
    });
    expect(code).toBe(0);
    const parsed = JSON.parse(lines.join("\n")) as { ok: boolean; platforms: unknown[] };
    expect(parsed.ok).toBe(true);
    expect(parsed.platforms).toHaveLength(5);
  });
});
