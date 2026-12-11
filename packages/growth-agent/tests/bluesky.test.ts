import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearBlueskySessions,
  listBlueskyNotifications,
  loadGrowthConfig,
  markBlueskyNotificationsSeen,
  pollFeedback,
  postBluesky,
  postBlueskyThread,
  processFeedback,
  replyToBlueskyNotification,
  replyToBlueskyPost,
} from "../src";
import type { BlueskyConfig, FetchLike } from "../src";

interface MockResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function mockFetch(responses: MockResponse[]): {
  fetchImpl: FetchLike;
  calls: Array<{ url: string; init: RequestInit; body?: unknown }>;
} {
  const calls: Array<{ url: string; init: RequestInit; body?: unknown }> = [];
  let index = 0;
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    let body: unknown;
    if (typeof init?.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    calls.push({ url, init: init ?? {}, body });
    const response = responses[Math.min(index, responses.length - 1)] ?? {};
    index += 1;
    return new Response(JSON.stringify(response.body ?? {}), {
      status: response.status ?? 200,
      headers: { "Content-Type": "application/json", ...(response.headers ?? {}) },
    });
  }) as FetchLike;
  return { fetchImpl, calls };
}

const config: BlueskyConfig = {
  handle: "transcreate.bsky.social",
  appPassword: "app-password",
  service: "https://bsky.social",
};

const session = {
  accessJwt: "jwt-1",
  refreshJwt: "refresh-1",
  did: "did:plc:abc",
  handle: "transcreate.bsky.social",
};

const created = (n: number) => ({
  uri: `at://did:plc:abc/app.bsky.feed.post/${n}`,
  cid: `cid-${n}`,
});

beforeEach(() => {
  clearBlueskySessions();
});

describe("Bluesky session", () => {
  it("creates a session once and reuses the JWT for later posts", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: session },
      { body: created(1) },
      { body: created(2) },
    ]);
    const first = await postBluesky(config, "hello", { fetchImpl, dryRun: false });
    const second = await postBluesky(config, "again", { fetchImpl, dryRun: false });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls[0]?.url).toBe("https://bsky.social/xrpc/com.atproto.server.createSession");
    expect(calls[0]?.body).toEqual({
      identifier: "transcreate.bsky.social",
      password: "app-password",
    });
    expect(calls[1]?.url).toBe("https://bsky.social/xrpc/com.atproto.repo.createRecord");
    expect(new Headers(calls[1]?.init.headers).get("Authorization")).toBe("Bearer jwt-1");
    expect(calls[1]?.body).toMatchObject({
      repo: "did:plc:abc",
      collection: "app.bsky.feed.post",
      record: { $type: "app.bsky.feed.post", text: "hello" },
    });
    if (first.ok) {
      expect(first.data).toMatchObject({
        uri: "at://did:plc:abc/app.bsky.feed.post/1",
        cid: "cid-1",
        url: "https://bsky.app/profile/transcreate.bsky.social/post/1",
      });
    }
  });

  it("refreshes the session once on 401", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: session },
      { status: 401, body: { message: "ExpiredToken" } },
      { body: { ...session, accessJwt: "jwt-2" } },
      { body: created(3) },
    ]);
    const result = await postBluesky(config, "retry", { fetchImpl, dryRun: false });
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(4);
    expect(calls[0]?.url).toContain("createSession");
    expect(new Headers(calls[1]?.init.headers).get("Authorization")).toBe("Bearer jwt-1");
    expect(calls[2]?.url).toContain("createSession");
    expect(new Headers(calls[3]?.init.headers).get("Authorization")).toBe("Bearer jwt-2");
  });
});

describe("Bluesky posts", () => {
  it("defaults to dry run and never calls the network", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const result = await postBluesky(config, "draft", { fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.dryRun).toBe(true);
      expect(result.data.url).toBe("https://bsky.app/dry-run");
    }
    expect(calls).toHaveLength(0);
  });

  it("rejects missing credentials and empty or overlong text", async () => {
    const missing = await postBluesky(
      { handle: "", appPassword: "" },
      "hello",
      { dryRun: true },
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("MISSING_CREDENTIALS");
    }

    const empty = await postBluesky(config, "   ", { dryRun: true });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error.code).toBe("INVALID_INPUT");
    }

    const long = await postBluesky(config, "ä".repeat(301), { dryRun: true });
    expect(long.ok).toBe(false);
    if (!long.ok) {
      expect(long.error.message).toContain("300");
    }
  });

  it("posts a thread with root and parent refs", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: session },
      { body: created(1) },
      { body: created(2) },
      { body: created(3) },
    ]);
    const result = await postBlueskyThread(config, ["one", "two", "three"], {
      fetchImpl,
      dryRun: false,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.map((post) => post.cid)).toEqual(["cid-1", "cid-2", "cid-3"]);
    }
    expect(calls).toHaveLength(4);

    const firstReply = (calls[2]?.body as { record: { reply?: unknown } }).record.reply;
    expect(firstReply).toEqual({
      root: { uri: created(1).uri, cid: created(1).cid },
      parent: { uri: created(1).uri, cid: created(1).cid },
    });
    const secondReply = (calls[3]?.body as { record: { reply?: unknown } }).record.reply;
    expect(secondReply).toEqual({
      root: { uri: created(1).uri, cid: created(1).cid },
      parent: { uri: created(2).uri, cid: created(2).cid },
    });
  });
});

describe("Bluesky notifications", () => {
  const notifications = {
    cursor: "next",
    seenAt: "2026-12-10T00:00:00.000Z",
    notifications: [
      {
        uri: "at://did:plc:abc/app.bsky.feed.post/10",
        cid: "cid-10",
        author: { handle: "dev.bsky.social", did: "did:plc:dev" },
        reason: "mention",
        isRead: false,
        indexedAt: "2026-12-11T10:00:00.000Z",
        record: { text: "@transcreate this translation feels off", createdAt: "2026-12-11T09:59:00.000Z" },
      },
      {
        uri: "at://did:plc:abc/app.bsky.feed.post/11",
        cid: "cid-11",
        author: { handle: "other.bsky.social", did: "did:plc:other" },
        reason: "reply",
        isRead: false,
        indexedAt: "2026-12-11T11:00:00.000Z",
        record: {
          text: "Same bug here",
          createdAt: "2026-12-11T10:59:00.000Z",
          reply: {
            root: { uri: "at://did:plc:abc/app.bsky.feed.post/1", cid: "root-cid" },
            parent: { uri: "at://did:plc:abc/app.bsky.feed.post/2", cid: "parent-cid" },
          },
        },
      },
      {
        uri: "at://did:plc:abc/app.bsky.feed.post/12",
        cid: "cid-12",
        author: { handle: "fan.bsky.social", did: "did:plc:fan" },
        reason: "like",
        isRead: true,
        indexedAt: "2026-12-11T12:00:00.000Z",
        record: {},
      },
    ],
  };

  it("lists mentions and replies with typed fields and reply refs", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: session }, { body: notifications }]);
    const result = await listBlueskyNotifications(config, { fetchImpl, limit: 20 });
    expect(result.ok).toBe(true);
    const url = calls[1]?.url ?? "";
    expect(url).toContain("app.bsky.notification.listNotifications?");
    expect(url).toContain("limit=20");
    expect(url).toContain("reasons=mention");
    expect(url).toContain("reasons=reply");
    expect(url).not.toContain("seenAt=");

    if (result.ok) {
      expect(result.data.seenAt).toBe("2026-12-10T00:00:00.000Z");
      expect(result.data.cursor).toBe("next");
      expect(result.data.items).toHaveLength(2);
      expect(result.data.items[0]).toMatchObject({
        uri: "at://did:plc:abc/app.bsky.feed.post/10",
        cid: "cid-10",
        authorHandle: "dev.bsky.social",
        authorDid: "did:plc:dev",
        text: "@transcreate this translation feels off",
        reason: "mention",
        createdAt: "2026-12-11T09:59:00.000Z",
        url: "https://bsky.app/profile/dev.bsky.social/post/10",
      });
      expect(result.data.items[1]?.reply).toEqual({
        root: { uri: "at://did:plc:abc/app.bsky.feed.post/1", cid: "root-cid" },
        parent: { uri: "at://did:plc:abc/app.bsky.feed.post/2", cid: "parent-cid" },
      });
    }
  });

  it("filters client-side by seenAt without sending the deprecated query param", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: session }, { body: notifications }]);
    const result = await listBlueskyNotifications(config, {
      fetchImpl,
      seenAt: "2026-12-11T10:30:00.000Z",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.items.map((item) => item.cid)).toEqual(["cid-11"]);
    }
    expect(calls[1]?.url).not.toContain("seenAt=");
  });

  it("updates seenAt through updateSeen", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: session },
      { body: { seenAt: "2026-12-11T13:00:00.000Z" } },
    ]);
    const result = await markBlueskyNotificationsSeen(
      config,
      "2026-12-11T13:00:00.000Z",
      { fetchImpl, dryRun: false },
    );
    expect(result.ok).toBe(true);
    expect(calls[1]?.url).toContain("app.bsky.notification.updateSeen");
    expect(calls[1]?.body).toEqual({ seenAt: "2026-12-11T13:00:00.000Z" });
  });

  it("replies to a notification post with its thread root", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: session }, { body: created(20) }]);
    const notification = {
      uri: "at://did:plc:abc/app.bsky.feed.post/11",
      cid: "cid-11",
      authorHandle: "other.bsky.social",
      authorDid: "did:plc:other",
      text: "Same bug here",
      reason: "reply",
      createdAt: "2026-12-11T10:59:00.000Z",
      isRead: false,
      url: "https://bsky.app/profile/other.bsky.social/post/11",
      reply: {
        root: { uri: "at://did:plc:abc/app.bsky.feed.post/1", cid: "root-cid" },
        parent: { uri: "at://did:plc:abc/app.bsky.feed.post/2", cid: "parent-cid" },
      },
    };
    const result = await replyToBlueskyNotification(config, notification, "Thanks, fixing", {
      fetchImpl,
      dryRun: false,
    });
    expect(result.ok).toBe(true);
    const body = calls[1]?.body as { record: { reply?: unknown } };
    expect(body.record.reply).toEqual({
      root: { uri: "at://did:plc:abc/app.bsky.feed.post/1", cid: "root-cid" },
      parent: { uri: "at://did:plc:abc/app.bsky.feed.post/11", cid: "cid-11" },
    });
  });

  it("replies to a plain post using the target as root", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: session }, { body: created(21) }]);
    const result = await replyToBlueskyPost(
      config,
      { uri: "at://did:plc:abc/app.bsky.feed.post/5", cid: "cid-5" },
      "Thanks",
      { fetchImpl, dryRun: false },
    );
    expect(result.ok).toBe(true);
    const body = calls[1]?.body as { record: { reply?: unknown } };
    expect(body.record.reply).toEqual({
      root: { uri: "at://did:plc:abc/app.bsky.feed.post/5", cid: "cid-5" },
      parent: { uri: "at://did:plc:abc/app.bsky.feed.post/5", cid: "cid-5" },
    });
  });

  it("surfaces Bluesky notifications in the feedback loop like other platforms", async () => {
    const { fetchImpl } = mockFetch([{ body: session }, { body: notifications }]);
    const growthConfig = loadGrowthConfig({
      BLUESKY_HANDLE: "transcreate.bsky.social",
      BLUESKY_APP_PASSWORD: "app-password",
      DRY_RUN: "true",
    });
    const polled = await pollFeedback({
      config: growthConfig,
      fetchImpl,
      platforms: ["bluesky"],
    });
    expect(polled.errors).toHaveLength(0);
    expect(polled.items).toHaveLength(2);
    expect(polled.items[0]).toMatchObject({
      platform: "bluesky",
      author: "dev.bsky.social",
      text: "@transcreate this translation feels off",
    });
    expect(polled.items[1]?.context).toMatchObject({
      replyParentUri: "at://did:plc:abc/app.bsky.feed.post/11",
      replyParentCid: "cid-11",
      replyRootUri: "at://did:plc:abc/app.bsky.feed.post/1",
    });

    const tempDir = mkdtempSync(join(tmpdir(), "bluesky-feedback-"));
    try {
      const result = await processFeedback(polled.items, {
        config: growthConfig,
        dryRun: true,
        fixturePath: join(tempDir, "feedback-regressions.json"),
        inboxDir: join(tempDir, "inbox"),
        canUseLlm: () => false,
      });
      expect(result.processed[0]?.classification.intent).toBe("translation_feels_off");
      expect(result.processed[0]?.fixTaskPath).toContain("bluesky");
      expect(result.processed[0]?.regressionAdded).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("returns readable errors for a failed session without leaking the password", async () => {
    const { fetchImpl } = mockFetch([
      { status: 401, body: { message: "Invalid identifier or password" } },
    ]);
    const result = await listBlueskyNotifications(config, { fetchImpl });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain("Invalid identifier or password");
      expect(result.error.message).not.toContain("app-password");
    }
  });
});
