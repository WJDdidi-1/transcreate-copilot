import {
  DEFAULT_OLLAMA_BASE_URL,
  LANGUAGES,
  isLanguageCode,
  isUiLanguagePreference,
  languageEnglishName,
  resolveNativeLanguage,
  resolveUiLanguage,
  type LanguageCode,
  type TranscreateTone,
  type UiLanguageCode,
  type UiLanguagePreference,
} from "@transcreate/core";
import { browser } from "wxt/browser";
import { DEFAULT_LOCAL_MODEL_ID } from "./local-model";
import { DEFAULT_SHORTCUT, isValidShortcut } from "./shortcut";
import {
  DEFAULT_TRIGGERS,
  normalizeTriggers,
  type TriggerRule,
} from "./triggers";
import {
  normalizeTargetLanguage,
  type TargetLanguagePreference,
} from "./target-language";

/** One saved OpenAI-compatible endpoint. */
export interface ApiProfile {
  id: string;
  name: string;
  /** Base URL without the trailing /chat/completions. */
  baseUrl: string;
  apiKey: string;
  model: string;
}

export { DEFAULT_LOCAL_MODEL_ID };

export interface ExtensionSettings {
  /** Multiple saved OpenAI-compatible endpoints. */
  apiProfiles: ApiProfile[];
  /** Which saved profile is used for the custom-API engine. */
  activeProfileId: string;
  /** Ollama's OpenAI-compatible base URL. Defaults to localhost, no key. */
  ollamaBaseUrl: string;
  /** Preferred local Ollama model; empty means auto-detect the first one. */
  ollamaModel: string;
  /** Hugging Face ONNX model used by the offscreen local engine. */
  localModelId: string;
  /** In-page shortcut, e.g. `Alt+T`. Matched by the content script. */
  shortcut: string;
  /** End-of-draft tokens such as `/tc`, `/tech`, or a custom token. */
  triggers: TriggerRule[];
  /** Output language: `auto` matches the page, or a fixed catalog code. */
  targetLang: TargetLanguagePreference;
  /** UI language preference; `auto` follows the browser. */
  uiLanguage: UiLanguagePreference;
  /** Native language preference; `auto` follows the browser. */
  nativeLang: "auto" | LanguageCode;
  personaBio: string;
  defaultTone: TranscreateTone;
  /** Insert the first variant into the focused editor automatically. */
  autoInsert: boolean;
}

/** Settings safe to hand to a content script: no secret material. */
export interface PublicSettings {
  uiLanguage: UiLanguageCode;
  nativeLang: LanguageCode;
  nativeLangName: string;
  shortcut: string;
  triggers: TriggerRule[];
  targetLang: TargetLanguagePreference;
  ollamaBaseUrl: string;
  ollamaModel: string;
  personaBio: string;
  defaultTone: TranscreateTone;
  autoInsert: boolean;
  hasApiKey: boolean;
}

export const SETTINGS_STORAGE_KEY = "transcreate:settings";

export const DEFAULT_PROFILE: ApiProfile = {
  id: "default",
  name: "",
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiProfiles: [DEFAULT_PROFILE],
  activeProfileId: DEFAULT_PROFILE.id,
  ollamaBaseUrl: DEFAULT_OLLAMA_BASE_URL,
  ollamaModel: "",
  localModelId: DEFAULT_LOCAL_MODEL_ID,
  shortcut: DEFAULT_SHORTCUT,
  triggers: DEFAULT_TRIGGERS.map((rule) => ({ ...rule })),
  targetLang: "auto",
  uiLanguage: "auto",
  nativeLang: "auto",
  personaBio: "",
  defaultTone: "casual",
  autoInsert: false,
};

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asTone(value: unknown): TranscreateTone {
  return value === "technical" || value === "storytelling" ? value : "casual";
}

function asUiLanguage(value: unknown): UiLanguagePreference {
  return isUiLanguagePreference(value) ? value : "auto";
}

function asShortcut(value: unknown): string {
  const stored = asString(value, "").trim();
  return stored && isValidShortcut(stored) ? stored : DEFAULT_SHORTCUT;
}

function asLocalModelId(value: unknown): string {
  const stored = asString(value, "").trim();
  return stored || DEFAULT_LOCAL_MODEL_ID;
}

/** Accept a code (`zh-CN`), `auto`, or a legacy English name. */
function asNativeLanguage(value: unknown): "auto" | LanguageCode {
  if (value === "auto") {
    return "auto";
  }
  if (isLanguageCode(value)) {
    return value;
  }
  if (typeof value === "string") {
    const needle = value.trim().toLowerCase();
    const match = LANGUAGES.find(
      (language) =>
        language.englishName.toLowerCase() === needle ||
        language.nativeName.toLowerCase() === needle ||
        language.code.toLowerCase() === needle,
    );
    if (match) {
      return match.code;
    }
  }
  return "auto";
}

export function newProfileId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to the timestamp-based id.
  }
  return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeProfile(value: unknown, index: number): ApiProfile | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const id = asString(record.id, "").trim() || `profile-${index + 1}`;
  return {
    id,
    name: asString(record.name, "").trim(),
    baseUrl: asString(record.baseUrl, "").trim(),
    apiKey: asString(record.apiKey, "").trim(),
    model: asString(record.model, "").trim(),
  };
}

function normalizeProfiles(record: Record<string, unknown>): ApiProfile[] {
  const raw = Array.isArray(record.apiProfiles) ? record.apiProfiles : [];
  const profiles: ApiProfile[] = [];
  const seen = new Set<string>();

  raw.forEach((value, index) => {
    const profile = normalizeProfile(value, index);
    if (!profile) {
      return;
    }
    let id = profile.id;
    while (seen.has(id)) {
      id = `${id}-${index + 1}`;
    }
    seen.add(id);
    profiles.push({ ...profile, id });
  });

  if (profiles.length === 0) {
    // Migrate the old single custom-API values into a profile verbatim. A saved
    // key, a non-default base URL, or a changed model is user data, so it must
    // survive the upgrade.
    profiles.push({
      id: DEFAULT_PROFILE.id,
      name: DEFAULT_PROFILE.name,
      baseUrl: asString(record.baseUrl, DEFAULT_PROFILE.baseUrl).trim() || DEFAULT_PROFILE.baseUrl,
      apiKey: asString(record.apiKey, DEFAULT_PROFILE.apiKey).trim(),
      model: asString(record.model, DEFAULT_PROFILE.model).trim() || DEFAULT_PROFILE.model,
    });
  }

  return profiles;
}

/**
 * Coerce anything from storage or a form into a complete settings object.
 *
 * Migration note: older builds stored one `baseUrl` / `apiKey` / `model` and a
 * web-AI selection. Those values are folded into the first profile; the web-AI
 * fields are dropped because generation never leaves the page anymore.
 */
export function normalizeSettings(value: unknown): ExtensionSettings {
  const record =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

  const profiles = normalizeProfiles(record);
  const requestedActive = asString(record.activeProfileId, "").trim();
  const activeProfileId = profiles.some((profile) => profile.id === requestedActive)
    ? requestedActive
    : (profiles[0]?.id ?? DEFAULT_PROFILE.id);

  return {
    apiProfiles: profiles,
    activeProfileId,
    ollamaBaseUrl:
      asString(record.ollamaBaseUrl, DEFAULT_SETTINGS.ollamaBaseUrl).trim() ||
      DEFAULT_SETTINGS.ollamaBaseUrl,
    ollamaModel: asString(record.ollamaModel, DEFAULT_SETTINGS.ollamaModel).trim(),
    localModelId: asLocalModelId(record.localModelId),
    shortcut: asShortcut(record.shortcut),
    triggers: normalizeTriggers(record.triggers),
    targetLang: normalizeTargetLanguage(record.targetLang),
    uiLanguage: asUiLanguage(record.uiLanguage),
    nativeLang: asNativeLanguage(record.nativeLang),
    personaBio: asString(record.personaBio, DEFAULT_SETTINGS.personaBio).trim(),
    defaultTone: asTone(record.defaultTone),
    autoInsert: asBoolean(record.autoInsert, DEFAULT_SETTINGS.autoInsert),
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
  return normalizeSettings(stored[SETTINGS_STORAGE_KEY]);
}

/**
 * Merge a settings patch over the currently stored object.
 *
 * Persistence used to write a whole normalized object. Any surface holding an
 * older snapshot (the popup open while the options page saved, or a profile
 * switch that only knows one field) then replaced every sibling key, which is
 * how engine and API-profile settings appeared to vanish after a reload.
 *
 * Omitted keys keep the stored value. Arrays (`apiProfiles`, `triggers`) are
 * replaced only when the patch includes them, because the settings page sends
 * the complete list it is editing.
 */
export function mergeSettings(stored: unknown, patch: unknown): ExtensionSettings {
  const base = normalizeSettings(stored);
  if (typeof patch !== "object" || patch === null) {
    return base;
  }

  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  return normalizeSettings(merged);
}

/**
 * Persist a partial settings object without dropping unrelated keys.
 *
 * Callers may pass either a full `ExtensionSettings` (the options form) or a
 * small patch (`{ uiLanguage }`, `{ activeProfileId }`).
 */
export async function saveSettings(
  patch: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
  const normalized = mergeSettings(stored[SETTINGS_STORAGE_KEY], patch);
  await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: normalized });
  return normalized;
}

export function activeProfile(settings: ExtensionSettings): ApiProfile | undefined {
  const match = settings.apiProfiles.find((profile) => profile.id === settings.activeProfileId);
  return match ?? settings.apiProfiles[0];
}

export function hasConfiguredKey(settings: ExtensionSettings): boolean {
  return (activeProfile(settings)?.apiKey.trim().length ?? 0) > 0;
}

/** Custom OpenAI-compatible endpoint: the only engine that requires a key. */
export function toLlmConfig(settings: ExtensionSettings) {
  const profile = activeProfile(settings);
  return {
    baseUrl: profile?.baseUrl || DEFAULT_PROFILE.baseUrl,
    apiKey: profile?.apiKey || "",
    model: profile?.model || DEFAULT_PROFILE.model,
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

/**
 * Public settings for the content script. `systemTag` is passed by the
 * background worker (`browser.i18n.getUILanguage()`), so `auto` resolves to a
 * concrete UI locale and native language before it crosses the boundary.
 */
export function toPublicSettings(
  settings: ExtensionSettings,
  systemTag?: string,
  preferredLanguages?: readonly string[],
): PublicSettings {
  const nativeLang = resolveNativeLanguage(settings.nativeLang, systemTag);
  return {
    uiLanguage: resolveUiLanguage(settings.uiLanguage, systemTag, preferredLanguages),
    nativeLang,
    nativeLangName: languageEnglishName(nativeLang),
    shortcut: settings.shortcut,
    triggers: settings.triggers,
    targetLang: settings.targetLang,
    ollamaBaseUrl: settings.ollamaBaseUrl,
    ollamaModel: settings.ollamaModel,
    personaBio: settings.personaBio,
    defaultTone: settings.defaultTone,
    autoInsert: settings.autoInsert,
    hasApiKey: hasConfiguredKey(settings),
  };
}
