import type { UiLanguageCode } from "./uiLanguages.js";
import { de } from "./locales/de.js";
import { en } from "./locales/en.js";
import { es } from "./locales/es.js";
import { fr } from "./locales/fr.js";
import { ja } from "./locales/ja.js";
import { ko } from "./locales/ko.js";
import { zhCN } from "./locales/zh-CN.js";
import { zhTW } from "./locales/zh-TW.js";

export type MessageKey = keyof typeof en;

/**
 * Every locale must define every English key. Because this is a mapped record,
 * omitting a key (or adding an unknown one) breaks `tsc`.
 */
export type MessageDictionary = Record<MessageKey, string>;

export type TranslateParams = Record<string, string | number>;

export const dictionaries: Record<UiLanguageCode, MessageDictionary> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  ko,
  es,
  fr,
  de,
};

/**
 * Minimal, dependency-free translation: look the key up in the locale (then
 * English), then replace `{token}` placeholders. Unknown placeholders are left
 * intact so literal text such as `{prompt}` can appear in a label.
 */
export function translate(
  locale: UiLanguageCode,
  key: MessageKey,
  params?: TranslateParams,
): string {
  const template = dictionaries[locale]?.[key] ?? en[key];
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function isMessageKey(value: unknown): value is MessageKey {
  return typeof value === "string" && value in en;
}

export { en };
