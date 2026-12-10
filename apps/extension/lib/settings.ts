import {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_WEB_AI_TARGET,
  LANGUAGES,
  isLanguageCode,
  isUiLanguagePreference,
  isWebAiTargetId,
  languageEnglishName,
  resolveNativeLanguage,
  resolveUiLanguage,
  type LanguageCode,
  type TranscreateTone,
  type UiLanguageCode,
  type UiLanguagePreference,
  type WebAiTargetId,
} from "@transcreate/core";
import { browser } from "wxt/browser";

/** The three user-facing engine modes. Zero-key is the default. */
export type EngineMode = "zero" | "ollama" | "custom";

/** The fifth web-AI card: a user-supplied URL. */
export type WebAiSelectionId = WebAiTargetId | "custom";

/** One saved OpenAI-compatible endpoint. */
export interface ApiProfile {
  id: string;
  name: string;
  /** Base URL without the trailing /chat/completions. */
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ExtensionSettings {
  /** Which engine family the drawer should prefer. */
  mode: EngineMode;
  /** Multiple saved OpenAI-compatible endpoints. */
  apiProfiles: ApiProfile[];
  /** Which saved profile is used for the custom-API engine. */
  activeProfileId: string;
  /** Ollama's OpenAI-compatible base URL. Defaults to localhost, no key. */
  ollamaBaseUrl: string;
  /** Selected local Ollama model, e.g. `llama3.2:latest`. */
  ollamaModel: string;
  /** Web AI opened by the zero-key super-prompt bridge. */
  webAiTarget: WebAiSelectionId;
  /** Display name for the custom web-AI card. */
  customWebAiName: string;
  /** URL template for the custom web-AI card; may contain `{prompt}`. */
  customWebAiUrl: string;
  /** UI language preference; `auto` follows the browser. */
  uiLanguage: UiLanguagePreference;
  /** Native language preference; `auto` follows the browser. */
  nativeLang: "auto" | LanguageCode;
  personaBio: string;
  defaultTone: TranscreateTone;
  /** Insert the first variant into the focused editor automatically. */
  autoInsert: boolean;
  /** Persisted Quick Start state: true after "Got it, hide". */
  quickStartCollapsed: boolean;
}

/** Settings safe to hand to a content script: no secret material. */
export interface PublicSettings {
  mode: EngineMode;
  uiLanguage: UiLanguageCode;
  nativeLang: LanguageCode;
  nativeLangName: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  webAiTarget: WebAiSelectionId;
  customWebAiName: string;
  customWebAiUrl: string;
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
  mode: "zero",
  apiProfiles: [DEFAULT_PROFILE],
  activeProfileId: DEFAULT_PROFILE.id,
  ollamaBaseUrl: DEFAULT_OLLAMA_BASE_URL,
  ollamaModel: "",
  webAiTarget: DEFAULT_WEB_AI_TARGET,
  customWebAiName: "",
  customWebAiUrl: "",
  uiLanguage: "auto",
  nativeLang: "auto",
  personaBio: "",
  defaultTone: "casual",
  autoInsert: false,
  quickStartCollapsed: false,
};

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asMode(value: unknown): EngineMode {
  return value === "ollama" || value === "custom" ? value : "zero";
}

function asWebAiSelection(value: unknown): WebAiSelectionId {
  if (value === "custom") {
    return "custom";
  }
  return isWebAiTargetId(value) ? value : DEFAULT_WEB_AI_TARGET;
}

function asTone(value: unknown): TranscreateTone {
  return value === "technical" || value === "storytelling" ? value : "casual";
}

function asUiLanguage(value: unknown): UiLanguagePreference {
  return isUiLanguagePreference(value) ? value : "auto";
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
 * Migration note: older builds stored one `baseUrl` / `apiKey` / `model`. When
 * no profile list exists those values are folded into the first profile, so no
 * key, URL, or model is lost. A saved key never switches the mode by itself;
 * zero-key stays the default until the user chooses otherwise.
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
    mode: asMode(record.mode),
    apiProfiles: profiles,
    activeProfileId,
    ollamaBaseUrl: asString(record.ollamaBaseUrl, DEFAULT_SETTINGS.ollamaBaseUrl).trim(),
    ollamaModel: asString(record.ollamaModel, DEFAULT_SETTINGS.ollamaModel).trim(),
    webAiTarget: asWebAiSelection(record.webAiTarget),
    customWebAiName: asString(record.customWebAiName, "").trim(),
    customWebAiUrl: asString(record.customWebAiUrl, "").trim(),
    uiLanguage: asUiLanguage(record.uiLanguage),
    nativeLang: asNativeLanguage(record.nativeLang),
    personaBio: asString(record.personaBio, DEFAULT_SETTINGS.personaBio).trim(),
    defaultTone: asTone(record.defaultTone),
    autoInsert: asBoolean(record.autoInsert, DEFAULT_SETTINGS.autoInsert),
    quickStartCollapsed: asBoolean(record.quickStartCollapsed, DEFAULT_SETTINGS.quickStartCollapsed),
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

export function activeProfile(settings: ExtensionSettings): ApiProfile | undefined {
  const match = settings.apiProfiles.find((profile) => profile.id === settings.activeProfileId);
  return match ?? settings.apiProfiles[0];
}

export function hasConfiguredKey(settings: ExtensionSettings): boolean {
  return (activeProfile(settings)?.apiKey.trim().length ?? 0) > 0;
}

/** Custom OpenAI-compatible endpoint: the only mode that requires a key. */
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
    mode: settings.mode,
    uiLanguage: resolveUiLanguage(settings.uiLanguage, systemTag, preferredLanguages),
    nativeLang,
    nativeLangName: languageEnglishName(nativeLang),
    ollamaBaseUrl: settings.ollamaBaseUrl,
    ollamaModel: settings.ollamaModel,
    webAiTarget: settings.webAiTarget,
    customWebAiName: settings.customWebAiName,
    customWebAiUrl: settings.customWebAiUrl,
    personaBio: settings.personaBio,
    defaultTone: settings.defaultTone,
    autoInsert: settings.autoInsert,
    hasApiKey: hasConfiguredKey(settings),
  };
}
