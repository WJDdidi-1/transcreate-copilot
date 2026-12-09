import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LANGUAGE_CODES,
  detectLanguage,
  languageDirection,
  languageEnglishName,
  resolveNativeLanguage,
} from "../src";

describe("language catalog", () => {
  it("ships exactly twenty unique languages", () => {
    expect(LANGUAGES).toHaveLength(20);
    expect(new Set(LANGUAGE_CODES).size).toBe(20);
    expect(new Set(LANGUAGES.map((language) => language.code)).size).toBe(20);
  });

  it("keeps the product order and native/English names intact", () => {
    expect(LANGUAGES.map((language) => language.code)).toEqual([
      "zh-CN",
      "zh-TW",
      "en",
      "ja",
      "ko",
      "es",
      "fr",
      "de",
      "pt",
      "ru",
      "ar",
      "hi",
      "it",
      "nl",
      "vi",
      "th",
      "id",
      "tr",
      "pl",
      "uk",
    ]);

    for (const language of LANGUAGES) {
      expect(language.nativeName.trim().length).toBeGreaterThan(0);
      expect(language.englishName.trim().length).toBeGreaterThan(0);
    }
    expect(languageEnglishName("zh-CN")).toBe("Simplified Chinese");
    expect(languageDirection("ar")).toBe("rtl");
    expect(languageDirection("en")).toBe("ltr");
  });
});

describe("language detection mapping", () => {
  it("maps the required examples", () => {
    expect(detectLanguage("zh-CN")).toBe("zh-CN");
    expect(detectLanguage("en-US")).toBe("en");
    expect(detectLanguage("ja")).toBe("ja");
    expect(detectLanguage("zh-TW")).toBe("zh-TW");
  });

  it("handles scripts, regions, casing, and legacy codes", () => {
    expect(detectLanguage("zh-Hant-HK")).toBe("zh-TW");
    expect(detectLanguage("zh-Hans-SG")).toBe("zh-CN");
    expect(detectLanguage("zh-HK")).toBe("zh-TW");
    expect(detectLanguage("pt_BR")).toBe("pt");
    expect(detectLanguage("ES-mx")).toBe("es");
    expect(detectLanguage("in")).toBe("id");
    expect(detectLanguage("id-ID")).toBe("id");
    expect(detectLanguage("uk-UA")).toBe("uk");
  });

  it("falls back to English for unknown or empty tags", () => {
    expect(detectLanguage("tlh")).toBe(DEFAULT_LANGUAGE);
    expect(detectLanguage("klingon")).toBe("en");
    expect(detectLanguage("")).toBe("en");
    expect(detectLanguage(undefined)).toBe("en");
    expect(detectLanguage(null)).toBe("en");
  });

  it("resolves the auto preference against the system tag", () => {
    expect(resolveNativeLanguage("auto", "ja-JP")).toBe("ja");
    expect(resolveNativeLanguage("", "de-DE")).toBe("de");
    expect(resolveNativeLanguage("fr", "ja-JP")).toBe("fr");
    expect(resolveNativeLanguage("not-a-language", "ko-KR")).toBe("ko");
  });
});
