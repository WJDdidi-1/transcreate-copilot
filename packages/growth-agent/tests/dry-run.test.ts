import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadGrowthConfig,
  parseBoolean,
  processFeedback,
} from "../src";
import type { FeedbackItem, GrowthConfig } from "../src";

const NOW = new Date("2026-12-09T12:00:00.000Z");

let tempDir: string;
let fixturePath: string;
let inboxDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "growth-agent-"));
  fixturePath = join(tempDir, "feedback-regressions.json");
  inboxDir = join(tempDir, "inbox");
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

function config(overrides: Partial<GrowthConfig> = {}): GrowthConfig {
  return {
    ...loadGrowthConfig({}),
    ...overrides,
  };
}

const bugItem: FeedbackItem = {
  platform: "reddit",
  id: "t1_abc",
  author: "someone",
  text: "The extension crashes every time I click rewrite. Here is the stack trace.",
  url: "https://reddit.com/r/SideProject/comments/x",
  context: { subreddit: "SideProject" },
};

describe("dry-run configuration", () => {
  it("defaults to DRY_RUN=true and AUTO_REPLY=false", () => {
    const loaded = loadGrowthConfig({});
    expect(loaded.dryRun).toBe(true);
    expect(loaded.autoReply).toBe(false);
  });

  it("parses explicit booleans and keeps the safe value for garbage", () => {
    expect(parseBoolean("false", true)).toBe(false);
    expect(parseBoolean("TRUE", false)).toBe(true);
    expect(parseBoolean("yes", false)).toBe(true);
    expect(parseBoolean("maybe", true)).toBe(true);
    expect(parseBoolean(undefined, true)).toBe(true);
  });

  it("reads every credential from the environment without inventing values", () => {
    const loaded = loadGrowthConfig({
      X_API_KEY: "k",
      REDDIT_USERNAME: "u",
      GITHUB_REPO: "o/r",
      DRY_RUN: "false",
    });
    expect(loaded.x.apiKey).toBe("k");
    expect(loaded.reddit.username).toBe("u");
    expect(loaded.github.repo).toBe("o/r");
    expect(loaded.dryRun).toBe(false);
    expect(loaded.x.apiSecret).toBe("");
  });
});

describe("processFeedback gating", () => {
  it("writes local regression + task but never sends or opens an issue in DRY_RUN", async () => {
    const send = vi.fn();
    const openIssue = vi.fn();
    const result = await processFeedback([bugItem], {
      config: config(),
      dryRun: true,
      autoReply: true,
      fixturePath,
      inboxDir,
      now: NOW,
      canUseLlm: () => false,
      send,
      openIssue,
    });

    expect(send).not.toHaveBeenCalled();
    expect(openIssue).not.toHaveBeenCalled();
    const entry = result.processed[0];
    expect(entry?.sent).toBe(false);
    expect(entry?.dryRun).toBe(true);
    expect(entry?.regressionAdded).toBe(true);
    expect(entry?.fixTaskPath).toContain(inboxDir);
    const cases = JSON.parse(readFileSync(fixturePath, "utf8")) as Array<{ id: string }>;
    expect(cases).toHaveLength(1);
    expect(cases[0]?.id).toBe("reddit:t1_abc");
    const task = readFileSync(String(entry?.fixTaskPath), "utf8");
    expect(task).toContain("T1_ROUTINE");
    expect(task).toContain("t1_abc");
  });

  it("opens an issue when not dry-run, but does not reply unless AUTO_REPLY", async () => {
    const send = vi.fn();
    const openIssue = vi.fn(async () => ({
      ok: true as const,
      dryRun: false,
      data: { number: 7, url: "https://github.com/o/r/issues/7" },
    }));
    const result = await processFeedback([bugItem], {
      config: config(),
      dryRun: false,
      autoReply: false,
      fixturePath,
      inboxDir,
      canUseLlm: () => false,
      send,
      openIssue,
    });
    expect(openIssue).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    expect(result.processed[0]?.issueUrl).toBe("https://github.com/o/r/issues/7");
  });

  it("sends a reply only when both gates are open", async () => {
    const send = vi.fn(async () => ({ ok: true as const, dryRun: false, data: { id: "1" } }));
    const result = await processFeedback([bugItem], {
      config: config(),
      dryRun: false,
      autoReply: true,
      fixturePath,
      inboxDir,
      canUseLlm: () => false,
      send,
      openIssue: async () => ({ ok: true as const, dryRun: false, data: { number: 1, url: "u" } }),
    });
    expect(send).toHaveBeenCalledOnce();
    expect(result.processed[0]?.sent).toBe(true);
  });

  it("never replies to spam and never writes a regression for it", async () => {
    const spam: FeedbackItem = {
      platform: "x",
      id: "spam-1",
      author: "bot",
      text: "Buy followers and likes, DM me for the cheapest promo.",
    };
    const send = vi.fn();
    const result = await processFeedback([spam], {
      config: config(),
      dryRun: false,
      autoReply: true,
      fixturePath,
      inboxDir,
      canUseLlm: () => false,
      send,
      openIssue: vi.fn(),
    });
    expect(send).not.toHaveBeenCalled();
    expect(result.processed[0]?.classification.intent).toBe("spam");
    expect(result.processed[0]?.fixTaskPath).toBeUndefined();
  });

  it("records connector errors without throwing", async () => {
    const result = await processFeedback([bugItem], {
      config: config(),
      dryRun: false,
      autoReply: true,
      fixturePath,
      inboxDir,
      canUseLlm: () => false,
      send: async () => ({
        ok: false,
        dryRun: false,
        error: { code: "RATE_LIMITED", message: "slow down", status: 429 },
      }),
      openIssue: async () => ({
        ok: false,
        dryRun: false,
        error: { code: "HTTP_ERROR", message: "no issue", status: 500 },
      }),
    });
    expect(result.processed[0]?.sent).toBe(false);
    expect(result.processed[0]?.error).toBe("slow down");
    expect(result.errors.map((error) => error.code)).toEqual(["HTTP_ERROR", "RATE_LIMITED"]);
  });
});
