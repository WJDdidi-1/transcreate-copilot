import {
  detectLanguage,
  isLanguageCode,
  languageEnglishName,
  type LanguageCode,
  type PlatformId,
} from "@transcreate/core";

export type TargetLanguagePreference = "auto" | LanguageCode;

export interface TargetLanguage {
  code: LanguageCode;
  /** English name used inside prompts. */
  name: string;
  /** Why this language won: an explicit setting, the page, or the platform. */
  source: "override" | "page" | "platform";
}

export interface ResolveTargetLanguageOptions {
  override: TargetLanguagePreference | string | null | undefined;
  /** `document.documentElement.lang`, e.g. `en-US` or `ja`. */
  pageLang?: string | null;
  /** The community being written for, when the page says nothing. */
  platformId?: PlatformId | null;
}

const PLATFORM_LANGUAGE: Record<PlatformId, LanguageCode> = {
  reddit: "en",
  x: "en",
  producthunt: "en",
};

function normalizePageLang(pageLang: string | null | undefined): string | undefined {
  const trimmed = pageLang?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Resolve the language the rewritten text should use.
 *
 * Priority: an explicit override → the page's own language → the platform's
 * native language (English for the three supported communities) → English.
 * This is what makes an English page stay English and a Japanese page stay
 * Japanese unless the user overrides it.
 */
export function resolveTargetLanguage(options: ResolveTargetLanguageOptions): TargetLanguage {
  const override = options.override;
  if (typeof override === "string" && override !== "auto" && isLanguageCode(override)) {
    return { code: override, name: languageEnglishName(override), source: "override" };
  }

  const pageLang = normalizePageLang(options.pageLang);
  if (pageLang) {
    const code = detectLanguage(pageLang);
    return { code, name: languageEnglishName(code), source: "page" };
  }

  const platform = options.platformId ? PLATFORM_LANGUAGE[options.platformId] : undefined;
  const code = platform ?? "en";
  return { code, name: languageEnglishName(code), source: "platform" };
}

/** Display label for the settings selector's auto option. */
export function isAutoTargetLanguage(value: unknown): value is "auto" {
  return value === "auto";
}

/** Normalize a stored output-language preference. */
export function normalizeTargetLanguage(value: unknown): TargetLanguagePreference {
  return isLanguageCode(value) ? value : "auto";
}
