/**
 * The native-language catalog: the twenty target languages a creator can
 * transcreate into, plus the detection logic that maps a browser/OS tag such as
 * `zh-CN` or `pt-BR` onto one of them.
 *
 * This file is pure TypeScript (no DOM, no Node) so both the extension and the
 * tests can import it.
 */

export const LANGUAGE_CODES = [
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
] as const;

export type LanguageCode = (typeof LANGUAGE_CODES)[number];

export interface Language {
  /** Stable BCP-47-ish code used in settings and prompts. */
  code: LanguageCode;
  /** The language's own name, always shown first in selectors. */
  nativeName: string;
  /** The English name, shown only when it differs from the native name. */
  englishName: string;
  /** Right-to-left scripts need the drawer flipped. */
  dir: "ltr" | "rtl";
}

/** Exactly the twenty supported native languages, in product order. */
export const LANGUAGES: readonly Language[] = [
  { code: "zh-CN", nativeName: "简体中文", englishName: "Simplified Chinese", dir: "ltr" },
  { code: "zh-TW", nativeName: "繁體中文", englishName: "Traditional Chinese", dir: "ltr" },
  { code: "en", nativeName: "English", englishName: "English", dir: "ltr" },
  { code: "ja", nativeName: "日本語", englishName: "Japanese", dir: "ltr" },
  { code: "ko", nativeName: "한국어", englishName: "Korean", dir: "ltr" },
  { code: "es", nativeName: "Español", englishName: "Spanish", dir: "ltr" },
  { code: "fr", nativeName: "Français", englishName: "French", dir: "ltr" },
  { code: "de", nativeName: "Deutsch", englishName: "German", dir: "ltr" },
  { code: "pt", nativeName: "Português", englishName: "Portuguese", dir: "ltr" },
  { code: "ru", nativeName: "Русский", englishName: "Russian", dir: "ltr" },
  { code: "ar", nativeName: "العربية", englishName: "Arabic", dir: "rtl" },
  { code: "hi", nativeName: "हिन्दी", englishName: "Hindi", dir: "ltr" },
  { code: "it", nativeName: "Italiano", englishName: "Italian", dir: "ltr" },
  { code: "nl", nativeName: "Nederlands", englishName: "Dutch", dir: "ltr" },
  { code: "vi", nativeName: "Tiếng Việt", englishName: "Vietnamese", dir: "ltr" },
  { code: "th", nativeName: "ภาษาไทย", englishName: "Thai", dir: "ltr" },
  { code: "id", nativeName: "Bahasa Indonesia", englishName: "Indonesian", dir: "ltr" },
  { code: "tr", nativeName: "Türkçe", englishName: "Turkish", dir: "ltr" },
  { code: "pl", nativeName: "Polski", englishName: "Polish", dir: "ltr" },
  { code: "uk", nativeName: "Українська", englishName: "Ukrainian", dir: "ltr" },
];

/** The language used when a browser tag matches nothing in the catalog. */
export const DEFAULT_LANGUAGE: LanguageCode = "en";

const BY_CODE = new Map<string, Language>(LANGUAGES.map((language) => [language.code, language]));

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === "string" && BY_CODE.has(value);
}

export function getLanguage(code: string): Language | undefined {
  return BY_CODE.get(code);
}

/** English name used inside prompts, e.g. "Simplified Chinese". */
export function languageEnglishName(code: LanguageCode): string {
  return BY_CODE.get(code)?.englishName ?? "English";
}

export function languageNativeName(code: LanguageCode): string {
  return BY_CODE.get(code)?.nativeName ?? "English";
}

export function languageDirection(code: string): "ltr" | "rtl" {
  return getLanguage(code)?.dir ?? "ltr";
}

/**
 * Map an arbitrary host language (`zh-CN`, `en-US`, `pt_BR`, `zh-Hant-TW`) to
 * one of the twenty catalog languages. Unknown or empty input falls back to
 * English.
 */
export function detectLanguage(tag: string | null | undefined): LanguageCode {
  if (!tag) {
    return DEFAULT_LANGUAGE;
  }

  const lower = tag.trim().toLowerCase().replace(/_/g, "-");
  if (!lower) {
    return DEFAULT_LANGUAGE;
  }

  // Chinese needs script-aware handling: Hant/ TW / HK / MO are Traditional.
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
  // `in` is the legacy ISO code for Indonesian; map it onto the catalog code.
  const normalized = base === "in" ? "id" : base;

  return isLanguageCode(normalized) ? normalized : DEFAULT_LANGUAGE;
}

/**
 * Resolve a stored native-language preference. `auto` follows the detected
 * system language.
 */
export function resolveNativeLanguage(
  preference: string | null | undefined,
  systemTag: string | null | undefined,
): LanguageCode {
  if (preference && preference !== "auto" && isLanguageCode(preference)) {
    return preference;
  }
  return detectLanguage(systemTag);
}
