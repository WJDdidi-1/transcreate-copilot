import { describe, expect, it } from "vitest";
import {
  UI_LANGUAGE_CODES,
  UI_LANGUAGES,
  dictionaries,
  detectUiLanguage,
  detectUiLanguageFromPreferences,
  en,
  getUiLanguage,
  resolveUiLanguage,
  translate,
} from "../src";

const locales = Object.entries(dictionaries);

describe("i18n dictionary completeness", () => {
  it("ships one dictionary for all eight UI languages plus auto detection", () => {
    expect(UI_LANGUAGES).toHaveLength(8);
    expect(UI_LANGUAGE_CODES).toHaveLength(8);
    expect(Object.keys(dictionaries).sort()).toEqual([...UI_LANGUAGE_CODES].sort());
    for (const code of UI_LANGUAGE_CODES) {
      expect(getUiLanguage(code)?.nativeName.trim().length).toBeGreaterThan(0);
    }
  });

  it("has every English key in every locale, with no extras and no blanks", () => {
    const englishKeys = (Object.keys(en) as (keyof typeof en)[]).sort();

    for (const [locale, dictionary] of locales) {
      const keys = Object.keys(dictionary).sort();
      expect(keys, `${locale} key set`).toEqual(englishKeys);

      for (const key of englishKeys) {
        const value = dictionary[key];
        expect(typeof value, `${locale}.${key} type`).toBe("string");
        expect(value.trim().length, `${locale}.${key} blank`).toBeGreaterThan(0);
      }
    }
  });

  it("preserves every interpolation placeholder in every locale", () => {
    const placeholderKeys = (Object.keys(en) as (keyof typeof en)[]).filter((key) => {
      return /\{\w+\}/.test(en[key]);
    });

    expect(placeholderKeys.length).toBeGreaterThan(0);
    for (const [locale, dictionary] of locales) {
      for (const key of placeholderKeys) {
        const englishTokens = [...en[key].matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
        const localeTokens = [...dictionary[key].matchAll(/\{(\w+)\}/g)]
          .map((match) => match[1])
          .sort();
        expect(localeTokens, `${locale}.${key} placeholders`).toEqual(englishTokens);
      }
    }
  });

  it("interpolates parameters and leaves literal unknown tokens intact", () => {
    expect(translate("en", "drawer.chars", { count: 42 })).toBe("42 chars");
    expect(translate("zh-CN", "drawer.chars", { count: 42 })).toBe("42 个字符");
    expect(translate("en", "inline.downloading")).toContain("{percent}");
    expect(translate("ja", "drawer.generate", {})).toBe("3つのバリアントを生成");
  });
});

describe("UI language detection", () => {
  it("maps browser tags onto the eight translated locales", () => {
    expect(detectUiLanguage("zh-CN")).toBe("zh-CN");
    expect(detectUiLanguage("en-US")).toBe("en");
    expect(detectUiLanguage("ja-JP")).toBe("ja");
    expect(detectUiLanguage("ko-KR")).toBe("ko");
    expect(detectUiLanguage("es-419")).toBe("es");
    expect(detectUiLanguage("fr-FR")).toBe("fr");
    expect(detectUiLanguage("de-DE")).toBe("de");
    expect(detectUiLanguage("zh-Hant-TW")).toBe("zh-TW");
  });

  it("falls back to English outside the translated set", () => {
    expect(detectUiLanguage("pt-BR")).toBe("en");
    expect(detectUiLanguage("ru")).toBe("en");
    expect(detectUiLanguage("")).toBe("en");
    expect(detectUiLanguage(undefined)).toBe("en");
  });

  it("resolves auto against the system tag", () => {
    expect(resolveUiLanguage("auto", "de-DE")).toBe("de");
    expect(resolveUiLanguage("ja", "en-US")).toBe("ja");
    expect(resolveUiLanguage("nope", "zh-Hant-HK")).toBe("zh-TW");
  });
});

describe("UI language first-run preferences", () => {
  it("honours a Chinese navigator.languages entry even when the UI language says English", () => {
    expect(
      detectUiLanguageFromPreferences("en-US", ["zh-Hans", "zh-CN", "en-US"]),
    ).toBe("zh-CN");
  });

  it("maps Traditional Chinese preferences to zh-TW, never English", () => {
    expect(detectUiLanguageFromPreferences("en-US", ["zh-TW", "en-US"])).toBe("zh-TW");
    expect(detectUiLanguageFromPreferences("en-US", ["zh-Hant-HK"])).toBe("zh-TW");
  });

  it("keeps English for non-Chinese preferences", () => {
    expect(detectUiLanguageFromPreferences("en-US", ["en-US", "de-DE"])).toBe("en");
    expect(detectUiLanguageFromPreferences("ja-JP", ["ja-JP", "en-US"])).toBe("ja");
  });

  it("falls back to the UI language for an empty or missing preference list", () => {
    expect(detectUiLanguageFromPreferences("zh-CN", [])).toBe("zh-CN");
    expect(detectUiLanguageFromPreferences("de-DE", undefined)).toBe("de");
    expect(detectUiLanguageFromPreferences(undefined, [])).toBe("en");
    expect(resolveUiLanguage("auto", "en-US", ["zh-Hans"])).toBe("zh-CN");
  });
});
