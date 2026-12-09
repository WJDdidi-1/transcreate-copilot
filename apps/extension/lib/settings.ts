import { browser } from "wxt/browser";

export interface ExtensionSettings {
  /** OpenAI-compatible base URL, without the trailing /chat/completions. */
  baseUrl: string;
  apiKey: string;
  model: string;
  nativeLang: string;
  personaBio: string;
}

/** Settings safe to hand to a content script: no secret material. */
export interface PublicSettings {
  baseUrl: string;
  model: string;
  nativeLang: string;
  personaBio: string;
  hasApiKey: boolean;
}

export function toPublicSettings(settings: ExtensionSettings): PublicSettings {
  return {
    baseUrl: settings.baseUrl,
    model: settings.model,
    nativeLang: settings.nativeLang,
    personaBio: settings.personaBio,
    hasApiKey: settings.apiKey.length > 0,
  };
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  nativeLang: "Simplified Chinese",
  personaBio: "",
};

export const SETTINGS_STORAGE_KEY = "transcreate:settings";

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/** Coerce anything from storage or a form into a complete settings object. */
export function normalizeSettings(value: unknown): ExtensionSettings {
  const record =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

  return {
    baseUrl: asString(record.baseUrl, DEFAULT_SETTINGS.baseUrl).trim(),
    apiKey: asString(record.apiKey, DEFAULT_SETTINGS.apiKey).trim(),
    model: asString(record.model, DEFAULT_SETTINGS.model).trim(),
    nativeLang: asString(record.nativeLang, DEFAULT_SETTINGS.nativeLang).trim(),
    personaBio: asString(record.personaBio, DEFAULT_SETTINGS.personaBio).trim(),
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
  return normalizeSettings(stored[SETTINGS_STORAGE_KEY]);
}

export async function saveSettings(settings: ExtensionSettings): Promise<ExtensionSettings> {
  const normalized = normalizeSettings(settings);
  await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: normalized });
  return normalized;
}

/** The core client accepts the same fields, so map explicitly for clarity. */
export function toLlmConfig(settings: ExtensionSettings) {
  return {
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    model: settings.model,
  };
}
