import { describe, expect, it } from "vitest";
import {
  buildTranscreateSuperPrompt,
  buildVibeCheckSuperPrompt,
  buildWebAiUrl,
  DEFAULT_WEB_AI_TARGET,
  getPlatformById,
  MAX_WEB_AI_QUERY_LENGTH,
  TONE_GUIDANCE,
  WEB_AI_TARGETS,
  type TranscreateInput,
  type VibeCheckInput,
} from "../src";

const transcreateInput: TranscreateInput = {
  sourceText: "我们做了一款帮助独立开发者写 Reddit 帖子的工具，终于上线了。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit",
  tone: "casual",
};

const vibeInput: VibeCheckInput = {
  foreignText: "ngl the demo slaps but the pricing is kinda mid",
  targetPlatform: "x",
  nativeLang: "Simplified Chinese",
};

describe("zero-key transcreation super prompt", () => {
  it("includes the platform culture and every banned AI phrase", () => {
    const platform = getPlatformById("reddit");
    const { prompt } = buildTranscreateSuperPrompt(transcreateInput);

    expect(prompt).toContain(platform.communityCulture[0] ?? "");
    for (const phrase of platform.bannedAiPhrases) {
      expect(prompt).toContain(phrase);
    }
  });

  it("includes tone guidance, length limits, the draft, and the JSON contract", () => {
    const { prompt } = buildTranscreateSuperPrompt(transcreateInput);

    expect(prompt).toContain(TONE_GUIDANCE.casual);
    expect(prompt).toContain("Length and layout limits");
    expect(prompt).toContain("300 characters maximum");
    expect(prompt).toContain(transcreateInput.sourceText);
    expect(prompt).toContain("Simplified Chinese");
    for (const field of [
      "variants",
      "label",
      "text",
      "whyItWorks",
      "culturalWarnings",
      "detectedAiCliches",
    ]) {
      expect(prompt).toContain(field);
    }
    expect(prompt).toContain("exactly 3 variants");
  });

  it("needs no key or configuration and tells the web AI to answer with JSON only", () => {
    const { prompt } = buildTranscreateSuperPrompt(transcreateInput);

    expect(prompt).not.toContain("API key");
    expect(prompt).toContain("complete cross-cultural transcreation brief");
    expect(prompt).toContain("reply with only the requested JSON object");
  });
});

describe("zero-key vibe-check super prompt", () => {
  it("includes platform rules, the foreign text, native language, and reply limits", () => {
    const platform = getPlatformById("x");
    const { prompt } = buildVibeCheckSuperPrompt(vibeInput);

    expect(prompt).toContain(platform.communityCulture[0] ?? "");
    expect(prompt).toContain(platform.bannedAiPhrases[0] ?? "");
    expect(prompt).toContain(vibeInput.foreignText);
    expect(prompt).toContain("Simplified Chinese");
    expect(prompt).toContain("Reply length and layout limits");
    expect(prompt).toContain("280 characters maximum");
    for (const field of ["vibe", "subtext", "slangAndSubtext", "replyAngles"]) {
      expect(prompt).toContain(field);
    }
    expect(prompt).toContain("complete cross-cultural vibe-check brief");
  });

  it("works for every supported platform without a key", () => {
    for (const platformId of ["reddit", "x", "producthunt"] as const) {
      const { prompt } = buildVibeCheckSuperPrompt({ ...vibeInput, targetPlatform: platformId });
      expect(prompt).toContain(getPlatformById(platformId).name);
      expect(prompt).not.toContain("API key");
    }
  });
});

describe("web AI targets and URL encoding", () => {
  it("ships the four selectable targets and defaults to ChatGPT", () => {
    expect(WEB_AI_TARGETS.map((target) => target.id)).toEqual([
      "chatgpt",
      "gemini",
      "claude",
      "deepseek",
    ]);
    expect(DEFAULT_WEB_AI_TARGET).toBe("chatgpt");
  });

  it("encodes the prompt into the ChatGPT query and round-trips exactly", () => {
    const prompt = "Line one & a #tag\n第二行: \"quoted\" + 100%";
    const { url, includedInQuery, target } = buildWebAiUrl(prompt);

    expect(target.id).toBe("chatgpt");
    expect(includedInQuery).toBe(true);
    expect(url.startsWith("https://chatgpt.com/?q=")).toBe(true);
    expect(url).toContain("%26");
    expect(url).toContain("%23");
    expect(url).toContain("%0A");
    expect(new URL(url).searchParams.get("q")).toBe(prompt);
  });

  it("opens query-less providers without a prompt parameter", () => {
    for (const id of ["gemini", "claude", "deepseek"] as const) {
      const { url, includedInQuery, target } = buildWebAiUrl("hello", id);
      expect(target.id).toBe(id);
      expect(includedInQuery).toBe(false);
      expect(url).toBe(target.url);
      expect(new URL(url).searchParams.has("q")).toBe(false);
    }
  });

  it("falls back to ChatGPT for an unknown stored target", () => {
    const { target } = buildWebAiUrl("hello", "not-a-provider");
    expect(target.id).toBe("chatgpt");
  });

  it("keeps the prompt out of the query when the encoded URL would be too long", () => {
    const prompt = "x".repeat(MAX_WEB_AI_QUERY_LENGTH + 1);
    const { url, includedInQuery, target } = buildWebAiUrl(prompt);

    expect(includedInQuery).toBe(false);
    expect(url).toBe(target.url);
  });
});
