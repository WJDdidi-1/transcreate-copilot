import {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_WEB_AI_TARGET,
  isWebAiTargetId,
  type WebAiTargetId,
} from "@transcreate/core";
import { browser } from "wxt/browser";

/** The three user-facing engine modes. Zero-key is the default. */
export type EngineMode = "zero" | "ollama" | "custom";

export interface ExtensionSettings {
  /** Which engine family the drawer should prefer. */
  mode: EngineMode;
  /** Custom OpenAI-compatible base URL, without the trailing /chat/completions. */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Ollama's OpenAI-compatible base URL. Defaults to localhost, no key. */
  ollamaBaseUrl: string;
  /** Selected local Ollama model, e.g. `llama3.2:latest`. */
  ollamaModel: string;
  /** Web AI opened by the zero-key super-prompt bridge. */
  webAiTarget: WebAiTargetId;
  nativeLang: string;
  personaBio: string;
}

/** Settings safe to hand to a content script: no secret material. */
export interface PublicSettings {
  mode: EngineMode;
  baseUrl: string;
  model: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  webAiTarget: WebAiTargetId;
  nativeLang: string;
  personaBio: string;
  hasApiKey: boolean;
}

export function toPublicSettings(settings: ExtensionSettings): PublicSettings {
  return {
    mode: settings.mode,
    baseUrl: settings.baseUrl,
    model: settings.model,
    ollamaBaseUrl: settings.ollamaBaseUrl,
    ollamaModel: settings.ollamaModel,
    webAiTarget: settings.webAiTarget,
    nativeLang: settings.nativeLang,
    personaBio: settings.personaBio,
    hasApiKey: settings.apiKey.length > 0,
  };
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  mode: "zero",
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  ollamaBaseUrl: DEFAULT_OLLAMA_BASE_URL,
  ollamaModel: "",
  webAiTarget: DEFAULT_WEB_AI_TARGET,
  nativeLang: "Simplified Chinese",
  personaBio: "",
};

export const SETTINGS_STORAGE_KEY = "transcreate:settings";

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asMode(value: unknown): EngineMode {
  return value === "ollama" || value === "custom" ? value : "zero";
}

function asWebAiTarget(value: unknown): WebAiTargetId {
  return isWebAiTargetId(value) ? value : DEFAULT_WEB_AI_TARGET;
}

/**
 * Coerce anything from storage or a form into a complete settings object.
 *
 * Migration note: an existing user may have saved `baseUrl` / `apiKey` /
 * `model`. Those values are preserved verbatim, but a saved key alone does not
 * switch them into mode 3 — the default stays zero-key until they choose
 * otherwise. Their values are already visible when they pick "Custom API".
 */
export function normalizeSettings(value: unknown): ExtensionSettings {
  const record =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

  return {
    mode: asMode(record.mode),
    baseUrl: asString(record.baseUrl, DEFAULT_SETTINGS.baseUrl).trim(),
    apiKey: asString(record.apiKey, DEFAULT_SETTINGS.apiKey).trim(),
    model: asString(record.model, DEFAULT_SETTINGS.model).trim(),
    ollamaBaseUrl: asString(record.ollamaBaseUrl, DEFAULT_SETTINGS.ollamaBaseUrl).trim(),
    ollamaModel: asString(record.ollamaModel, DEFAULT_SETTINGS.ollamaModel).trim(),
    webAiTarget: asWebAiTarget(record.webAiTarget),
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

/** Custom OpenAI-compatible endpoint: the only mode that requires a key. */
export function toLlmConfig(settings: ExtensionSettings) {
  return {
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    model: settings.model,
  };
}

/** Ollama exposes an OpenAI-compatible API and never needs a key. */
export function toOllamaLlmConfig(settings: ExtensionSettings, model: string) {
  return {
    baseUrl: settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
    apiKey: "",
    model,
    allowEmptyApiKey: true,
  };
}
