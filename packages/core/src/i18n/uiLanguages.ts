/**
 * UI languages: the eight interface translations plus the `auto` preference
 * that follows the browser/OS language.
 */

export const UI_LANGUAGE_CODES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "fr", "de"] as const;

export type UiLanguageCode = (typeof UI_LANGUAGE_CODES)[number];

/** `auto` is stored; the resolved locale is always one of the eight codes. */
export type UiLanguagePreference = "auto" | UiLanguageCode;

export interface UiLanguage {
  code: UiLanguageCode;
  /** Endonym shown in the UI language menu. */
  nativeName: string;
  /** English name, shown as a secondary label. */
  englishName: string;
}

export const UI_LANGUAGES: readonly UiLanguage[] = [
  { code: "zh-CN", nativeName: "简体中文", englishName: "Simplified Chinese" },
  { code: "zh-TW", nativeName: "繁體中文", englishName: "Traditional Chinese" },
  { code: "en", nativeName: "English", englishName: "English" },
  { code: "ja", nativeName: "日本語", englishName: "Japanese" },
  { code: "ko", nativeName: "한국어", englishName: "Korean" },
  { code: "es", nativeName: "Español", englishName: "Spanish" },
  { code: "fr", nativeName: "Français", englishName: "French" },
  { code: "de", nativeName: "Deutsch", englishName: "German" },
];

export const DEFAULT_UI_LANGUAGE: UiLanguageCode = "en";

const UI_BY_CODE = new Map<string, UiLanguage>(UI_LANGUAGES.map((language) => [language.code, language]));

export function isUiLanguageCode(value: unknown): value is UiLanguageCode {
  return typeof value === "string" && UI_BY_CODE.has(value);
}

export function isUiLanguagePreference(value: unknown): value is UiLanguagePreference {
  return value === "auto" || isUiLanguageCode(value);
}

export function getUiLanguage(code: string): UiLanguage | undefined {
  return UI_BY_CODE.get(code);
}

/**
 * Map a browser tag onto a translated UI locale. Tags outside the eight fall
 * back to English, which every dictionary is complete for.
 */
export function detectUiLanguage(tag: string | null | undefined): UiLanguageCode {
  if (!tag) {
    return DEFAULT_UI_LANGUAGE;
  }

  const lower = tag.trim().toLowerCase().replace(/_/g, "-");
  if (!lower) {
    return DEFAULT_UI_LANGUAGE;
  }

  if (lower.startsWith("zh")) {
    if (
      lower.includes("hant") ||
      lower.startsWith("zh-tw") ||
      lower.startsWith("zh-hk") ||
      lower.startsWith("zh-mo")
    ) {
      return "zh-TW";
    }
    return "zh-CN";
  }

  const base = lower.split("-")[0] ?? "";
  return isUiLanguageCode(base) ? base : DEFAULT_UI_LANGUAGE;
}

export function resolveUiLanguage(
  preference: string | null | undefined,
  systemTag: string | null | undefined,
): UiLanguageCode {
  if (preference && preference !== "auto" && isUiLanguageCode(preference)) {
    return preference;
  }
  return detectUiLanguage(systemTag);
}
