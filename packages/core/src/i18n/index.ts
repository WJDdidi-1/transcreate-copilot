export {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  LANGUAGES,
  detectLanguage,
  getLanguage,
  isLanguageCode,
  languageDirection,
  languageEnglishName,
  languageNativeName,
  resolveNativeLanguage,
} from "./languages.js";
export type { Language, LanguageCode } from "./languages.js";

export {
  DEFAULT_UI_LANGUAGE,
  UI_LANGUAGE_CODES,
  UI_LANGUAGES,
  detectUiLanguage,
  detectUiLanguageFromPreferences,
  getUiLanguage,
  isUiLanguageCode,
  isUiLanguagePreference,
  resolveUiLanguage,
} from "./uiLanguages.js";
export type { UiLanguage, UiLanguageCode, UiLanguagePreference } from "./uiLanguages.js";

export { dictionaries, en, isMessageKey, translate } from "./messages.js";
export type { MessageDictionary, MessageKey, TranslateParams } from "./messages.js";
