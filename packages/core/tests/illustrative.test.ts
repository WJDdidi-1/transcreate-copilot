import { describe, expect, it } from "vitest";
import {
  ALL_BANNED_PHRASES,
  findIllustrativeRanges,
  isInIllustrativeRange,
  scanBannedPhrases,
} from "../src";

const phrase = "thrilled to announce";

describe("illustrative spans", () => {
  it("covers double quotes, curly quotes, inline code, and blockquote lines", () => {
    const text = [
      'He wrote "thrilled to announce" in the draft.',
      "She called it “game changing” once.",
      "The rule catches `delve into` in seconds.",
      "> a blockquote that keeps its example",
      "Plain sentence with no example.",
    ].join("\n");

    const ranges = findIllustrativeRanges(text);
    const quoted = text.indexOf('"thrilled');
    const curly = text.indexOf("“game");
    const code = text.indexOf("`delve");
    const blockquote = text.indexOf("> a blockquote");

    expect(isInIllustrativeRange(quoted, quoted + 5, ranges)).toBe(true);
    expect(isInIllustrativeRange(curly, curly + 5, ranges)).toBe(true);
    expect(isInIllustrativeRange(code, code + 5, ranges)).toBe(true);
    expect(isInIllustrativeRange(blockquote, blockquote + 5, ranges)).toBe(true);
    // A phrase after the quoted span is not illustrative.
    const outside = text.indexOf("Plain sentence");
    expect(isInIllustrativeRange(outside, outside + 5, ranges)).toBe(false);
  });
});

describe("scanBannedPhrases illustrative option", () => {
  it("reports a quoted example by default, and exempts it when asked", () => {
    const text = `The audit flags "thrilled to announce" and stops there.`;

    expect(scanBannedPhrases(text, ALL_BANNED_PHRASES)).toHaveLength(1);
    expect(
      scanBannedPhrases(text, ALL_BANNED_PHRASES, { ignoreIllustrative: true }),
    ).toHaveLength(0);
  });

  it("still fails real usage, including the same phrase outside the quotes", () => {
    const text = `We are thrilled to announce our launch. Someone quoted "thrilled to announce" too.`;
    const hits = scanBannedPhrases(text, ALL_BANNED_PHRASES, { ignoreIllustrative: true });

    expect(hits).toHaveLength(1);
    expect(hits[0]?.phrase).toBe(phrase);
    expect(hits[0]?.line).toBe(1);
  });

  it("exempts an inline-code example on its own line", () => {
    const text = ["Context:", "`thrilled to announce`", "Nothing else."].join("\n");

    expect(scanBannedPhrases(text, ALL_BANNED_PHRASES)).toHaveLength(1);
    expect(
      scanBannedPhrases(text, ALL_BANNED_PHRASES, { ignoreIllustrative: true }),
    ).toHaveLength(0);
  });
});
