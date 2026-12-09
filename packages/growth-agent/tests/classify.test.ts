import { describe, expect, it, vi } from "vitest";
import { scanBannedPhrases } from "@transcreate/core";
import {
  classifyFeedback,
  classifyWithEscalation,
  draftReply,
  isActionable,
} from "../src";
import type { FeedbackIntent } from "../src";

describe("local intent classification", () => {
  const cases: Array<[string, FeedbackIntent]> = [
    ["The extension crashes when I select a tweet. Here is the stack trace.", "bug_report"],
    ["It does not work on the Product Hunt page at all.", "bug_report"],
    ["这个按钮点了报错，打不开设置页。", "bug_report"],
    ["Please add support for LinkedIn posts.", "feature_request"],
    ["希望支持小红书和公众号。", "feature_request"],
    ["The English output sounds unnatural, like a literal translation.", "translation_feels_off"],
    ["这段英文读起来很怪，有点像机翻。", "translation_feels_off"],
    ["Love it, this is really helpful. Thank you!", "praise"],
    ["太好用了，谢谢！", "praise"],
    ["How do I use it with a local Ollama model?", "question"],
    ["这个支持本地模型吗？", "question"],
    ["Buy followers and likes, DM me for the cheapest promo.", "spam"],
    ["加微信免费领取推广名额。", "spam"],
  ];

  it.each(cases)("classifies %s", (text, expected) => {
    expect(classifyFeedback(text).intent).toBe(expected);
  });

  it("lets an actionable bug outrank praise in the same message", () => {
    const result = classifyFeedback("Love the idea, but it crashes every time I click rewrite.");
    expect(result.intent).toBe("bug_report");
    expect(isActionable(result.intent)).toBe(true);
  });

  it("marks ambiguous text as needing an LLM", () => {
    const result = classifyFeedback("Hmm, interesting. Not sure what to think yet.");
    expect(result.intent).toBe("other");
    expect(result.needsLlm).toBe(true);
    expect(result.confidence).toBe(0);
  });

  it("keeps clear local matches away from the LLM", () => {
    const result = classifyFeedback("The app crashes on startup.");
    expect(result.needsLlm).toBe(false);
    expect(result.source).toBe("local");
  });
});

describe("quota-gated escalation", () => {
  it("does not call the LLM for a confident local classification", async () => {
    const llm = vi.fn(async () => "feature_request" as const);
    const result = await classifyWithEscalation("It crashes on startup.", {
      llm,
      canUseLlm: () => true,
    });
    expect(result.intent).toBe("bug_report");
    expect(llm).not.toHaveBeenCalled();
  });

  it("escalates an ambiguous item when the quota router allows T1", async () => {
    const llm = vi.fn(async () => "feature_request" as const);
    const result = await classifyWithEscalation("Hmm, interesting direction.", {
      llm,
      canUseLlm: () => true,
    });
    expect(llm).toHaveBeenCalledOnce();
    expect(result.intent).toBe("feature_request");
    expect(result.source).toBe("llm");
    expect(result.confidence).toBe(0.7);
  });

  it("stays local when quota pressure denies the escalation", async () => {
    const llm = vi.fn(async () => "feature_request" as const);
    const result = await classifyWithEscalation("Hmm, interesting direction.", {
      llm,
      canUseLlm: () => false,
    });
    expect(llm).not.toHaveBeenCalled();
    expect(result.source).toBe("local");
    expect(result.matched.join(" ")).toContain("quota");
  });
});

describe("drafted replies", () => {
  const baseItem = {
    platform: "reddit" as const,
    id: "abc",
    author: "someone",
    text: "It crashes.",
  };

  it.each([
    "bug_report",
    "feature_request",
    "translation_feels_off",
    "praise",
    "spam",
    "question",
    "other",
  ] as const)("keeps the %s reply free of blacklisted phrases", (intent) => {
    const body = draftReply(baseItem, {
      intent,
      confidence: 0.9,
      matched: [],
      needsLlm: false,
      source: "local",
    });
    expect(scanBannedPhrases(body)).toEqual([]);
  });

  it("never auto-drafts a spam reply", () => {
    const body = draftReply(baseItem, {
      intent: "spam",
      confidence: 0.95,
      matched: [],
      needsLlm: false,
      source: "local",
    });
    expect(body).toBe("");
  });
});
