import { describe, expect, it } from "vitest";
import {
  ALL_BANNED_PHRASES,
  buildTranscreatePrompts,
  getPlatformById,
  platformRules,
  REGISTER_GUIDANCE,
  scanBannedPhrases,
  WEAK_VERB_SUBSTITUTIONS,
  WRITING_VOICE_BANNED_PHRASES,
  WRITING_VOICE_STRUCTURE_NOTES,
  WRITING_VOICE_TONE_GUIDANCE,
} from "../src";

describe("merged writing voice", () => {
  it("deduplicates platform blacklists and writing-voice extras", () => {
    expect(new Set(ALL_BANNED_PHRASES).size).toBe(ALL_BANNED_PHRASES.length);

    const platformPhrases = platformRules.flatMap((rule) => rule.bannedAiPhrases);
    for (const phrase of platformPhrases) {
      expect(ALL_BANNED_PHRASES).toContain(phrase);
    }
    for (const phrase of WRITING_VOICE_BANNED_PHRASES) {
      expect(ALL_BANNED_PHRASES).toContain(phrase);
    }

    // Extras must genuinely add coverage rather than repeat a platform list.
    const uniquePlatformPhrases = new Set(platformPhrases);
    const addedByVoice = WRITING_VOICE_BANNED_PHRASES.filter(
      (phrase) => !uniquePlatformPhrases.has(phrase),
    );
    expect(addedByVoice.length).toBeGreaterThan(10);
    expect(ALL_BANNED_PHRASES.length).toBe(uniquePlatformPhrases.size + addedByVoice.length);
  });

  it("carries the tone spectrum and structure notes from the local writing skill", () => {
    expect(REGISTER_GUIDANCE.map((entry) => entry.register)).toEqual([
      "changelog / release notes",
      "issue / PR reply",
      "launch post (Reddit / V2EX / Dev.to)",
      "HN / technical comment",
    ]);
    expect(WRITING_VOICE_TONE_GUIDANCE.join(" ")).toContain("One idea per sentence");
    expect(WRITING_VOICE_TONE_GUIDANCE.join(" ")).toContain("Admit one real limitation");
    expect(WRITING_VOICE_STRUCTURE_NOTES.join(" ")).toContain("concrete scene before the product name");
    expect(WEAK_VERB_SUBSTITUTIONS).toContainEqual({ replace: "utilize", with: "use" });
  });

  it("scans English phrases case-insensitively with line and column", () => {
    const text = "First line is fine.\nWe are THRILLED TO ANNOUNCE a seamless integration.";
    const hits = scanBannedPhrases(text);
    const phrases = hits.map((hit) => hit.phrase);
    expect(phrases).toContain("thrilled to announce");
    expect(phrases).toContain("seamless integration");
    const thrilled = hits.find((hit) => hit.phrase === "thrilled to announce");
    expect(thrilled?.line).toBe(2);
    expect(thrilled?.column).toBeGreaterThan(0);
    expect(thrilled?.excerpt).toContain("THRILLED TO ANNOUNCE");
  });

  it("scans Chinese marketing residue", () => {
    const text = "我们赋能开发者，打造闭环，一键颠覆行业。";
    const hits = scanBannedPhrases(text);
    const phrases = hits.map((hit) => hit.phrase);
    expect(phrases).toContain("赋能");
    expect(phrases).toContain("闭环");
    expect(phrases).toContain("颠覆");
  });

  it("returns no hits for clean concrete copy", () => {
    const text = "I kept losing an hour a day to meeting notes, so I built a tool that turns them into tickets.";
    expect(scanBannedPhrases(text)).toEqual([]);
  });

  it("finds every occurrence, including repeats on the same line", () => {
    const hits = scanBannedPhrases("Game-changer. Another game-changer.");
    expect(hits.filter((hit) => hit.phrase === "game-changer")).toHaveLength(2);
  });
});

describe("prompt integration", () => {
  it("injects the merged voice guidance into the transcreation prompt", () => {
    const { system, user } = buildTranscreatePrompts({
      sourceText: "我们做了一款工具。",
      sourceLang: "Simplified Chinese",
      targetPlatform: "reddit",
      tone: "casual",
    });
    const prompt = `${system}\n${user}`;
    expect(prompt).toContain("WRITING VOICE");
    expect(prompt).toContain("Registers:");
    expect(prompt).toContain("launch post (Reddit / V2EX / Dev.to)");
    expect(prompt).toContain("Admit one real limitation");
    // Platform rules still drive the prompt.
    expect(prompt).toContain(getPlatformById("reddit").bannedAiPhrases[0]);
  });
});
