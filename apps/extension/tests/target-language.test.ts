import { describe, expect, it } from "vitest";
import { normalizeTargetLanguage, resolveTargetLanguage } from "../lib/target-language";

describe("target-language resolution", () => {
  it("honours an explicit override before the page", () => {
    const target = resolveTargetLanguage({
      override: "de",
      pageLang: "ja",
      platformId: "reddit",
    });
    expect(target).toEqual({ code: "de", name: "German", source: "override" });
  });

  it("matches the page language for auto", () => {
    expect(
      resolveTargetLanguage({ override: "auto", pageLang: "en-US", platformId: "x" }),
    ).toMatchObject({ code: "en", source: "page" });
    expect(
      resolveTargetLanguage({ override: "auto", pageLang: "ja", platformId: "x" }),
    ).toMatchObject({ code: "ja", name: "Japanese", source: "page" });
    expect(
      resolveTargetLanguage({ override: "auto", pageLang: "zh-Hant-TW", platformId: "reddit" }),
    ).toMatchObject({ code: "zh-TW", source: "page" });
  });

  it("falls back to the community language when the page has none", () => {
    expect(
      resolveTargetLanguage({ override: "auto", pageLang: "", platformId: "producthunt" }),
    ).toMatchObject({ code: "en", source: "platform" });
    expect(resolveTargetLanguage({ override: "auto", platformId: "reddit" })).toMatchObject({
      code: "en",
      source: "platform",
    });
  });

  it("falls back to English with no page and no platform", () => {
    expect(resolveTargetLanguage({ override: "auto" })).toMatchObject({
      code: "en",
      source: "platform",
    });
  });

  it("normalizes stored preferences", () => {
    expect(normalizeTargetLanguage("ja")).toBe("ja");
    expect(normalizeTargetLanguage("auto")).toBe("auto");
    expect(normalizeTargetLanguage("klingon")).toBe("auto");
    expect(normalizeTargetLanguage(undefined)).toBe("auto");
  });
});
