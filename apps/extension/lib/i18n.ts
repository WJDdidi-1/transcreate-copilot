import {
  detectUiLanguageFromPreferences,
  languageDirection,
  resolveUiLanguage,
  translate,
  type MessageKey,
  type TranslateParams,
  type UiLanguageCode,
  type UiLanguagePreference,
} from "@transcreate/core";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { browser } from "wxt/browser";
import { SETTINGS_STORAGE_KEY, normalizeSettings } from "./settings";

/** The browser/OS tag used for `auto`, with a safe fallback. */
export function systemLanguageTag(): string {
  try {
    const tag = browser.i18n?.getUILanguage?.();
    if (typeof tag === "string" && tag.trim()) {
      return tag;
    }
  } catch {
    // `i18n` is unavailable in some test/SSR scopes; fall back to navigator.
  }
  if (typeof navigator !== "undefined" && typeof navigator.language === "string") {
    return navigator.language;
  }
  return "en";
}

/** The ordered browser language preferences, when the host exposes them. */
export function systemLanguageTags(): string[] {
  try {
    if (typeof navigator !== "undefined" && Array.isArray(navigator.languages)) {
      return navigator.languages.filter((tag): tag is string => typeof tag === "string");
    }
  } catch {
    // Some sandboxed scopes hide `navigator`; the UI language is enough.
  }
  return [];
}

export type TFunction = (key: MessageKey, params?: TranslateParams) => string;

interface I18nContextValue {
  locale: UiLanguageCode;
  systemLocale: UiLanguageCode;
  dir: "ltr" | "rtl";
  t: TFunction;
  /** Preview a language immediately, before the settings form is saved. */
  previewLocale: (preference: UiLanguagePreference) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Loads the UI-language preference once, resolves `auto` against the browser,
 * and keeps every tab in sync through `storage.onChanged`. Content scripts get
 * the same provider, so an in-page drawer switches language with the popup.
 */
export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: UiLanguagePreference;
}) {
  const [preference, setPreference] = useState<UiLanguagePreference>(initialLocale ?? "auto");
  const systemLocale = useMemo(
    () => detectUiLanguageFromPreferences(systemLanguageTag(), systemLanguageTags()),
    [],
  );

  useEffect(() => {
    let active = true;

    browser.storage.local
      .get(SETTINGS_STORAGE_KEY)
      .then((stored) => {
        if (active) {
          setPreference(normalizeSettings(stored[SETTINGS_STORAGE_KEY]).uiLanguage);
        }
      })
      .catch(() => {
        // Keep `auto`; translation still works with the English dictionary.
      });

    const onChanged = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ): void => {
      if (areaName !== "local" || !(SETTINGS_STORAGE_KEY in changes)) {
        return;
      }
      setPreference(normalizeSettings(changes[SETTINGS_STORAGE_KEY]?.newValue).uiLanguage);
    };

    browser.storage.onChanged.addListener(onChanged);
    return () => {
      active = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const locale = resolveUiLanguage(preference, systemLanguageTag(), systemLanguageTags());

  const t = useCallback<TFunction>(
    (key, params) => translate(locale, key, params),
    [locale],
  );

  const previewLocale = useCallback((next: UiLanguagePreference) => {
    setPreference(next);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      systemLocale,
      dir: languageDirection(locale),
      t,
      previewLocale,
    }),
    [locale, systemLocale, t, previewLocale],
  );

  // `createElement` keeps this file a `.ts` module (no JSX) as the architecture
  // calls for, while still providing a normal React context provider.
  return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used inside <I18nProvider>.");
  }
  return context;
}
