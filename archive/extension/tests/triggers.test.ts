import { describe, expect, it } from "vitest";
import {
  DEFAULT_TRIGGERS,
  createTriggerRule,
  hasDuplicateTrigger,
  isValidTriggerToken,
  matchTextTrigger,
  normalizeTriggers,
} from "../lib/triggers";

const rules = DEFAULT_TRIGGERS;

describe("trigger parsing", () => {
  it("matches each default token only at the end of the text", () => {
    const cases: [string, string][] = [
      ["/tc ", "/tc"],
      ["// ", "//"],
      ["/casual ", "/casual"],
      ["/tech ", "/tech"],
      ["/story ", "/story"],
    ];
    for (const [text, token] of cases) {
      const match = matchTextTrigger(`draft text ${text}`, rules);
      expect(match, text).not.toBeNull();
      expect(match?.rule.token).toBe(token);
      expect(match?.draft).toBe("draft text");
    }
  });

  it("handles Enter as well as space", () => {
    expect(matchTextTrigger("draft /tc\n", rules)?.separator).toBe("\n");
    expect(matchTextTrigger("draft /tc ", rules)?.separator).toBe(" ");
  });

  it("ignores mid-text occurrences and text without a separator", () => {
    expect(matchTextTrigger("/tc this is the draft", rules)).toBeNull();
    expect(matchTextTrigger("draft /tc", rules)).toBeNull();
    expect(matchTextTrigger("draft /tc more words ", rules)).toBeNull();
  });

  it("ignores escaped tokens", () => {
    expect(matchTextTrigger("draft \\/tc ", rules)).toBeNull();
    expect(matchTextTrigger("draft \\\\/tc ", rules)).not.toBeNull();
  });

  it("never treats URLs as the // trigger", () => {
    expect(matchTextTrigger("see https://example.com ", rules)).toBeNull();
    expect(matchTextTrigger("see https://example.com/x ", rules)).toBeNull();
  });

  it("requires a word boundary before the token", () => {
    expect(matchTextTrigger("nonsense/tc ", rules)).toBeNull();
    expect(matchTextTrigger("(draft) /tc ", rules)?.draft).toBe("(draft)");
    expect(matchTextTrigger("这个工具/tc ", rules)?.draft).toBe("这个工具");
  });

  it("ignores an empty draft", () => {
    expect(matchTextTrigger("/tc ", rules)).toBeNull();
  });

  it("matches longer custom tokens before shorter ones", () => {
    const custom = [
      { id: "a", token: "/t", tone: "casual" as const, platform: "auto" as const },
      { id: "b", token: "/tc", tone: "technical" as const, platform: "auto" as const },
    ];
    expect(matchTextTrigger("draft /tc ", custom)?.rule.id).toBe("b");
  });

  it("matches a custom token with its tone and platform", () => {
    const custom = normalizeTriggers([
      { id: "launch", token: "/launch", tone: "storytelling", platform: "producthunt" },
    ]);
    const match = matchTextTrigger("we shipped /launch ", custom);
    expect(match?.rule).toMatchObject({
      token: "/launch",
      tone: "storytelling",
      platform: "producthunt",
    });
  });
});

describe("trigger configuration", () => {
  it("validates tokens", () => {
    expect(isValidTriggerToken("/tc")).toBe(true);
    expect(isValidTriggerToken("//")).toBe(true);
    expect(isValidTriggerToken("tc")).toBe(false);
    expect(isValidTriggerToken("/two words")).toBe(false);
    expect(isValidTriggerToken("/this-token-is-way-too-long-for-a-shortcut")).toBe(false);
  });

  it("keeps defaults when storage is missing or malformed", () => {
    expect(normalizeTriggers(undefined).map((rule) => rule.token)).toEqual(
      DEFAULT_TRIGGERS.map((rule) => rule.token),
    );
    expect(normalizeTriggers("nope").map((rule) => rule.token)).toEqual(
      DEFAULT_TRIGGERS.map((rule) => rule.token),
    );
  });

  it("preserves an intentionally empty list, drops duplicates, and repairs fields", () => {
    expect(normalizeTriggers([])).toEqual([]);
    const normalized = normalizeTriggers([
      { token: "/tc", tone: "loud", platform: "myspace" },
      { token: "/tc", tone: "casual", platform: "x" },
      { token: "bad token" },
    ]);
    expect(normalized).toHaveLength(1);
    expect(normalized[0]).toMatchObject({ token: "/tc", tone: "default", platform: "auto" });
  });

  it("detects duplicate tokens and creates stable custom rules", () => {
    expect(hasDuplicateTrigger(DEFAULT_TRIGGERS, "/tc")).toBe(true);
    expect(hasDuplicateTrigger(DEFAULT_TRIGGERS, "/new")).toBe(false);
    const rule = createTriggerRule("/new");
    expect(rule.token).toBe("/new");
    expect(rule.id.length).toBeGreaterThan(0);
  });
});
