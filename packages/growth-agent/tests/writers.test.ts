import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendRegressionCase,
  buildFeedbackIssue,
  buildFixTask,
  writeFixTask,
} from "../src";
import { classifyFeedback } from "../src";
import type { FeedbackItem } from "../src";

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "growth-writers-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const item: FeedbackItem = {
  platform: "devto",
  id: "comment-9",
  author: "reader",
  text: "The first paragraph still sounds like a translation.",
  url: "https://dev.to/reader/comment/9",
  context: { articleId: "123" },
};

describe("regression fixture writer", () => {
  it("creates the fixture and appends a typed case", () => {
    const fixture = join(tempDir, "fixtures", "feedback-regressions.json");
    const classification = classifyFeedback(item.text);
    const result = appendRegressionCase(item, classification, fixture, new Date("2026-12-09T12:00:00Z"));
    expect(result.added).toBe(true);
    expect(result.total).toBe(1);

    const cases = JSON.parse(readFileSync(fixture, "utf8")) as Array<Record<string, unknown>>;
    expect(cases[0]).toMatchObject({
      id: "devto:comment-9",
      platform: "devto",
      intent: "translation_feels_off",
      source: "growth-agent",
      recordedAt: "2026-12-09T12:00:00.000Z",
    });
  });

  it("deduplicates by platform and id without dropping existing cases", () => {
    const fixture = join(tempDir, "feedback-regressions.json");
    const classification = classifyFeedback(item.text);
    appendRegressionCase(item, classification, fixture);
    const second = appendRegressionCase(item, classification, fixture);
    expect(second.added).toBe(false);
    expect(second.total).toBe(1);

    const other: FeedbackItem = { ...item, id: "comment-10" };
    const third = appendRegressionCase(other, classification, fixture);
    expect(third.added).toBe(true);
    expect(third.total).toBe(2);
  });
});

describe("fix task writer", () => {
  it("writes a token-frugal task with quota guidance and the report", () => {
    const classification = classifyFeedback(item.text);
    const path = writeFixTask(item, classification, join(tempDir, "inbox"), new Date("2026-12-09T12:00:00Z"));
    expect(path.startsWith(join(tempDir, "inbox"))).toBe(true);
    const task = readFileSync(path, "utf8");
    expect(task).toContain("[Auto-Feedback]");
    expect(task).toContain("translation feels off");
    expect(task).toContain("T1_ROUTINE on OpenCode Go");
    expect(task).toContain("packages/core/tests/fixtures/feedback-regressions.json");
    expect(task).toContain("sounds like a translation");
  });

  it("truncates a long report and keeps the template compact", () => {
    const classification = classifyFeedback("bug: crash");
    const huge: FeedbackItem = { ...item, text: `crash ${"x".repeat(5_000)}` };
    const task = buildFixTask(huge, classification);
    expect(task.length).toBeLessThan(3_000);
  });
});

describe("GitHub issue body", () => {
  it("builds a labelled, actionable issue", () => {
    const classification = classifyFeedback(item.text);
    const issue = buildFeedbackIssue(item, classification);
    expect(issue.title.startsWith("[Auto-Feedback] translation feels off:")).toBe(true);
    expect(issue.body).toContain("dev.to/reader/comment/9");
    expect(issue.body).toContain("packages/core/tests/fixtures/");
    expect(issue.body).toContain("keep core browser-safe");
  });
});
