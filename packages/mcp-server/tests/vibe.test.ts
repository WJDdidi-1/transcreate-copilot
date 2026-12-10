import { describe, expect, it } from "vitest";
import { decodeThreadVibe } from "../src/tools/vibe.js";
import { platformIdSchema } from "../src/types.js";

describe("decode_thread_vibe", () => {
  it("decodes Reddit slang with meanings and nuances", () => {
    const result = decodeThreadVibe({
      foreignText:
        "OP is right. ELI5 how the scheduler works? IMO the docs are WIP, but AFAIK the old path still works. TIL.",
      platform: "reddit",
    });
    const terms = result.slang.map((entry) => entry.term);
    expect(terms).toContain("OP");
    expect(terms).toContain("ELI5");
    expect(terms).toContain("IMO");
    expect(terms).toContain("WIP");
    expect(terms).toContain("AFAIK");
    expect(terms).toContain("TIL");
    const op = result.slang.find((entry) => entry.term === "OP");
    expect(op?.meaning).toContain("original poster");
    expect(op?.occurrences).toBeGreaterThanOrEqual(1);
  });

  it("detects HN-specific vocabulary", () => {
    const result = decodeThreadVibe({
      foreignText:
        "Show HN: I built this. LGTM on the code, but there is a footgun in the default config. Ask HN: any repro?",
      platform: "hackernews",
    });
    const terms = result.slang.map((entry) => entry.term);
    expect(terms).toContain("Show HN");
    expect(terms).toContain("LGTM");
    expect(terms).toContain("footgun");
    expect(terms).toContain("Ask HN");
    expect(result.culturalCues.join(" ").toLowerCase()).toContain("show hn");
  });

  it("detects X slang and ratios", () => {
    const result = decodeThreadVibe({
      foreignText:
        "ngl this is a mid take. The ratio will be brutal. touch grass, fr. smh",
      platform: "x",
    });
    const terms = result.slang.map((entry) => entry.term);
    expect(terms).toContain("ngl");
    expect(terms).toContain("mid");
    expect(terms).toContain("ratio");
    expect(terms).toContain("touch grass");
    expect(terms).toContain("fr");
    expect(terms).toContain("smh");
  });

  it("detects sarcasm markers and explains the caution", () => {
    const result = decodeThreadVibe({
      foreignText: "Sure, that will scale. Good luck with that. /s",
      platform: "x",
    });
    const markers = result.sarcasm.map((entry) => entry.marker);
    expect(markers).toContain("/s");
    expect(markers).toContain("good luck with that");
    expect(result.subtextSignals.join(" ").toLowerCase()).toContain("sarcasm");
    expect(result.cautions.join(" ").toLowerCase()).toContain("sarcasm");
  });

  it("does not force sarcasm onto Product Hunt or Dev.to", () => {
    const ph = decodeThreadVibe({ foreignText: "Good luck with that launch! /s", platform: "producthunt" });
    expect(ph.sarcasm).toEqual([]);
    const devto = decodeThreadVibe({ foreignText: "Good luck with that launch! /s", platform: "devto" });
    expect(devto.sarcasm).toEqual([]);
  });

  it("detects Chinese forum slang without needing word boundaries", () => {
    const result = decodeThreadVibe({
      foreignText: "楼主说得对，这个方案有点阴阳怪气。我踩坑了，蹲一个后续。大佬们怎么看？",
      platform: "reddit",
    });
    const terms = result.slang.map((entry) => entry.term);
    expect(terms).toContain("楼主");
    expect(terms).toContain("阴阳怪气");
    expect(terms).toContain("踩坑");
    expect(terms).toContain("蹲一个");
    expect(terms).toContain("大佬");
    expect(result.cautions.join(" ").toLowerCase()).toContain("chinese");
  });

  it("returns the scaffold and exactly three reply angles for clean text", () => {
    const result = decodeThreadVibe({
      foreignText: "How do you measure onboarding completion in a small product?",
      platform: "reddit",
    });
    expect(result.framework).toHaveLength(6);
    expect(result.replyAngles).toHaveLength(3);
    expect(result.replyAngles.map((entry) => entry.stance)).toEqual([
      "low-risk",
      "curious",
      "contrarian",
    ]);
    expect(result.vibe.length).toBeGreaterThan(10);
    expect(result.subtext.length).toBeGreaterThan(10);
    expect(result.vibeSignals.length).toBeGreaterThan(0);
    expect(result.subtextSignals.length).toBeGreaterThan(0);
  });

  it("works for every platform and rejects empty or invalid input", () => {
    for (const platform of platformIdSchema.options) {
      const result = decodeThreadVibe({ foreignText: "this is fine", platform });
      expect(result.platform).toBe(platform);
      expect(result.replyAngles).toHaveLength(3);
    }
    expect(() => decodeThreadVibe({ foreignText: "", platform: "reddit" })).toThrow();
    expect(() => decodeThreadVibe({ foreignText: "hi", platform: "myspace" } as never)).toThrow();
    expect(() => decodeThreadVibe({ platform: "reddit" } as never)).toThrow();
  });

  it("handles long text and punctuation-only text", () => {
    const long = decodeThreadVibe({
      foreignText: "the docs are WIP and OP knows it. ".repeat(2_000),
      platform: "reddit",
    });
    expect(long.slang.length).toBeGreaterThan(0);

    const punctuation = decodeThreadVibe({ foreignText: "?!?!?!", platform: "x" });
    expect(punctuation.vibeSignals.length).toBeGreaterThan(0);
    expect(punctuation.replyAngles).toHaveLength(3);
  });
});
