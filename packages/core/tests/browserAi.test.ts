import { describe, expect, it, vi } from "vitest";
import {
  checkBrowserAiAvailability,
  getBrowserAiModel,
  transcreateWithBrowserAi,
  vibeCheckWithBrowserAi,
  type BrowserAiModelApi,
  type TranscreateInput,
  type VibeCheckInput,
} from "../src";

const transcreateInput: TranscreateInput = {
  sourceText: "我们做了一款帮助独立开发者写 Reddit 帖子的工具。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit",
  tone: "casual",
};

const transcreateFixture = {
  variants: [
    { label: "Story", text: "I built this because...", whyItWorks: "Concrete and personal." },
    { label: "Teardown", text: "What worked and what did not...", whyItWorks: "Evidence-first." },
    { label: "Question", text: "How do you handle...", whyItWorks: "Invites peers." },
  ],
  culturalWarnings: ["The launch phrasing sounds promotional on Reddit."],
  detectedAiCliches: [
    { phrase: "终于上线了", explanation: "Literal launch announcement; natives lead with the problem." },
  ],
};

const vibeInput: VibeCheckInput = {
  foreignText: "ngl the demo slaps but the pricing is mid",
  targetPlatform: "x",
  nativeLang: "Simplified Chinese",
};

const vibeFixture = {
  vibe: "Warm but skeptical.",
  subtext: "They want proof, not a pitch.",
  slangAndSubtext: [{ term: "mid", meaning: "mediocre" }],
  replyAngles: [
    { label: "Direct", text: "fair — here's the part that isn't mid", whyItWorks: "Plays along." },
    { label: "Curious", text: "what would make it useful for you?", whyItWorks: "Invites specifics." },
  ],
};

interface FakeApi {
  api: BrowserAiModelApi;
  prompt: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

function fakeApi(availability: string, reply: string | (() => Promise<string>)): FakeApi {
  const prompt = vi.fn(async (_input: string) => (typeof reply === "string" ? reply : reply()));
  const destroy = vi.fn();
  const create = vi.fn(async () => ({ prompt, destroy }));
  return {
    api: { availability: async () => availability, create },
    prompt,
    create,
    destroy,
  };
}

describe("getBrowserAiModel", () => {
  it("detects the global LanguageModel API and the legacy self.ai.languageModel API", () => {
    const fake = fakeApi("available", "{}");
    expect(getBrowserAiModel({ LanguageModel: fake.api })).toBe(fake.api);
    expect(getBrowserAiModel({ ai: { languageModel: fake.api } })).toBe(fake.api);
  });

  it("returns undefined when the browser has no built-in AI", () => {
    expect(getBrowserAiModel({})).toBeUndefined();
    expect(getBrowserAiModel({ ai: {} })).toBeUndefined();
    expect(getBrowserAiModel(null)).toBeUndefined();
  });
});

describe("checkBrowserAiAvailability", () => {
  it("normalizes available, downloadable, downloading, and unavailable states", async () => {
    expect((await checkBrowserAiAvailability(fakeApi("available", "{}").api)).availability).toBe(
      "available",
    );
    expect((await checkBrowserAiAvailability(fakeApi("downloadable", "{}").api)).availability).toBe(
      "downloadable",
    );
    expect((await checkBrowserAiAvailability(fakeApi("downloading", "{}").api)).availability).toBe(
      "downloading",
    );
    expect((await checkBrowserAiAvailability(fakeApi("no", "{}").api)).availability).toBe(
      "unavailable",
    );
  });

  it("supports the older capabilities() shape and reports a missing API readably", async () => {
    const capabilityApi = {
      capabilities: async () => ({ available: "readily" }),
      create: async () => ({ prompt: async () => "{}" }),
    };
    expect((await checkBrowserAiAvailability(capabilityApi)).availability).toBe("available");

    const missing = await checkBrowserAiAvailability(undefined);
    expect(missing.availability).toBe("unavailable");
    expect(missing.message).toContain("not available");
  });
});

describe("transcreateWithBrowserAi", () => {
  it("runs on-device, validates the JSON, and destroys the session", async () => {
    const fake = fakeApi("available", JSON.stringify(transcreateFixture));

    const result = await transcreateWithBrowserAi(fake.api, transcreateInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.variants).toHaveLength(3);
      expect(result.data.detectedAiCliches[0]?.phrase).toBe("终于上线了");
    }

    expect(fake.create).toHaveBeenCalledTimes(1);
    expect(fake.prompt).toHaveBeenCalledTimes(1);
    const userPrompt = String(fake.prompt.mock.calls[0]?.[0]);
    expect(userPrompt).toContain(transcreateInput.sourceText);
    expect(userPrompt).toContain("Reddit");
    expect(fake.destroy).toHaveBeenCalledTimes(1);
  });

  it("folds the system prompt into the message when initialPrompts are rejected", async () => {
    const prompt = vi.fn(async (_input: string) => JSON.stringify(transcreateFixture));
    const create = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("initialPrompts unsupported"))
      .mockResolvedValueOnce({ prompt, destroy: vi.fn() });

    const result = await transcreateWithBrowserAi(
      { availability: async () => "available", create },
      transcreateInput,
    );

    expect(result.ok).toBe(true);
    expect(create).toHaveBeenCalledTimes(2);
    expect(String(prompt.mock.calls[0]?.[0])).toContain("TransCreate Copilot");
  });

  it("returns a downloadable message instead of attempting generation", async () => {
    const fake = fakeApi("downloadable", "{}");
    const result = await transcreateWithBrowserAi(fake.api, transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("downloadable");
      expect(result.reason).toContain("not downloaded");
    }
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("falls back with a typed reason when there is no API or the output is unusable", async () => {
    const unavailable = await transcreateWithBrowserAi(undefined, transcreateInput);
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok) {
      expect(unavailable.code).toBe("unavailable");
    }

    const malformed = await transcreateWithBrowserAi(
      fakeApi("available", "I cannot do that.").api,
      transcreateInput,
    );
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.code).toBe("invalid_json");
    }
  });
});

describe("vibeCheckWithBrowserAi", () => {
  it("runs the vibe check on-device and returns reply angles", async () => {
    const result = await vibeCheckWithBrowserAi(
      fakeApi("available", JSON.stringify(vibeFixture)).api,
      vibeInput,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.replyAngles).toHaveLength(2);
      expect(result.data.slangAndSubtext[0]?.term).toBe("mid");
    }
  });
});
