import { describe, expect, it } from "vitest";
import {
  buildTranscreatePrompts,
  buildVibeCheckPrompts,
  getPlatformById,
  transcreateResponseSchema,
  vibeCheckResponseSchema,
  type TranscreateInput,
} from "../src";

const baseInput: TranscreateInput = {
  sourceText: "我们做了一款帮独立开发者写 Reddit 帖子的工具，终于上线了。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit",
  tone: "casual",
};

const validTranscreateResponse = {
  variants: [
    { label: "Story", text: "I got tired of...", whyItWorks: "Opens with a concrete frustration." },
    { label: "Teardown", text: "Here's what I tried...", whyItWorks: "Evidence-first." },
    { label: "Question", text: "How do you...", whyItWorks: "Invites comparison." },
  ],
  culturalWarnings: ["The original launch framing reads as an ad on Reddit."],
  detectedAiCliches: [
    { phrase: "终于上线了", explanation: "A literal 'finally launched' reads like an announcement." },
  ],
};

describe("transcreation prompt assembly", () => {
  it("includes every required input and response contract field", () => {
    const { system, user } = buildTranscreatePrompts(baseInput);
    const prompt = `${system}\n${user}`;

    expect(prompt).toContain(baseInput.sourceText);
    expect(prompt).toContain("Simplified Chinese");
    expect(prompt).toContain("Reddit");
    expect(prompt).toContain("variants");
    expect(prompt).toContain("label");
    expect(prompt).toContain("text");
    expect(prompt).toContain("whyItWorks");
    expect(prompt).toContain("culturalWarnings");
    expect(prompt).toContain("detectedAiCliches");
    expect(prompt).toContain("exactly 3 variants");
    expect(user).toContain("SOURCE DRAFT:");
    expect(user).toContain("<<<SOURCE");
  });

  it("drives the prompt with the platform's culture, blacklist, structure, and red flags", () => {
    const platform = getPlatformById("reddit");
    const { user } = buildTranscreatePrompts(baseInput);

    expect(user).toContain(platform.communityCulture[0] ?? "");
    expect(user).toContain(platform.structureGuidelines[0] ?? "");
    expect(user).toContain(platform.redFlags[0] ?? "");
    for (const phrase of platform.bannedAiPhrases) {
      expect(user).toContain(phrase);
    }
  });

  it("renders platform-specific rules rather than generic advice", () => {
    const reddit = buildTranscreatePrompts(baseInput).user;
    const productHunt = buildTranscreatePrompts({
      ...baseInput,
      targetPlatform: "producthunt",
    }).user;

    expect(reddit).not.toBe(productHunt);
    expect(productHunt).toContain("first comment");
    expect(reddit).toContain("9:1");
    expect(productHunt).not.toContain("9:1");
  });

  it("changes tone guidance and wording when the tone changes", () => {
    const casual = buildTranscreatePrompts({ ...baseInput, tone: "casual" }).user;
    const technical = buildTranscreatePrompts({ ...baseInput, tone: "technical" }).user;
    const storytelling = buildTranscreatePrompts({ ...baseInput, tone: "storytelling" }).user;

    expect(casual).not.toBe(technical);
    expect(casual).toContain("Conversational and first-person");
    expect(technical).toContain("Precise and evidence-first");
    expect(storytelling).toContain("specific moment of friction");
  });

  it("includes optional persona and decoded context when provided", () => {
    const { user } = buildTranscreatePrompts({
      ...baseInput,
      personaBio: "Indie hacker building developer tools in Shanghai.",
      contextSnippet: "The thread is about burnout, not a launch.",
    });

    expect(user).toContain("Indie hacker building developer tools in Shanghai.");
    expect(user).toContain("The thread is about burnout, not a launch.");
  });

  it("rejects empty source text", () => {
    expect(() => buildTranscreatePrompts({ ...baseInput, sourceText: "   " })).toThrow();
  });
});

describe("transcreation response schema", () => {
  it("accepts exactly three variants with warnings and clichés", () => {
    expect(transcreateResponseSchema.parse(validTranscreateResponse).variants).toHaveLength(3);
  });

  it("rejects a response with the wrong number of variants", () => {
    const result = transcreateResponseSchema.safeParse({
      ...validTranscreateResponse,
      variants: validTranscreateResponse.variants.slice(0, 2),
    });
    expect(result.success).toBe(false);
  });

  it("rejects variants missing an explanation field", () => {
    const result = transcreateResponseSchema.safeParse({
      ...validTranscreateResponse,
      variants: [{ label: "x", text: "y" }, ...validTranscreateResponse.variants.slice(1)],
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing top-level keys", () => {
    expect(
      transcreateResponseSchema.safeParse({ variants: validTranscreateResponse.variants }).success,
    ).toBe(false);
  });
});

describe("vibe check prompt assembly", () => {
  const vibeInput = {
    foreignText: "ngl this is kinda mid but the demo slaps",
    targetPlatform: "x" as const,
    nativeLang: "Simplified Chinese",
  };

  it("includes platform rules, native language, foreign text, and response fields", () => {
    const { system, user } = buildVibeCheckPrompts(vibeInput);
    const prompt = `${system}\n${user}`;
    const platform = getPlatformById("x");

    expect(prompt).toContain(vibeInput.foreignText);
    expect(prompt).toContain("Simplified Chinese");
    expect(prompt).toContain(platform.communityCulture[0] ?? "");
    expect(prompt).toContain(platform.bannedAiPhrases[0] ?? "");
    expect(prompt).toContain("vibe");
    expect(prompt).toContain("subtext");
    expect(prompt).toContain("slangAndSubtext");
    expect(prompt).toContain("replyAngles");
    expect(user).toContain("exactly 2 or 3");
  });

  it("validates a vibe response with two reply angles", () => {
    const parsed = vibeCheckResponseSchema.parse({
      vibe: "Playful but lukewarm.",
      subtext: "They are teasing the demo, not the team.",
      slangAndSubtext: [{ term: "mid", meaning: "mediocre", nuance: "mildly dismissive" }],
      replyAngles: [
        { label: "Self-deprecating", text: "fair, the demo carries it", whyItWorks: "Matches the joke." },
        { label: "Curious", text: "what would make it not mid for you?", whyItWorks: "Invites detail." },
      ],
    });
    expect(parsed.replyAngles).toHaveLength(2);
  });

  it("rejects fewer than two or more than three reply angles", () => {
    const base = {
      vibe: "v",
      subtext: "s",
      slangAndSubtext: [],
      replyAngles: [
        { label: "a", text: "a", whyItWorks: "a" },
        { label: "b", text: "b", whyItWorks: "b" },
      ],
    };
    expect(vibeCheckResponseSchema.safeParse(base).success).toBe(true);
    expect(
      vibeCheckResponseSchema.safeParse({ ...base, replyAngles: base.replyAngles.slice(0, 1) })
        .success,
    ).toBe(false);
    expect(
      vibeCheckResponseSchema.safeParse({
        ...base,
        replyAngles: [
          ...base.replyAngles,
          { label: "c", text: "c", whyItWorks: "c" },
          { label: "d", text: "d", whyItWorks: "d" },
        ],
      }).success,
    ).toBe(false);
  });
});
