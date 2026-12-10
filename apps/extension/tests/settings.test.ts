import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The extension settings module talks to `chrome.storage.local` through
 * `wxt/browser`. This in-memory stand-in lets the tests exercise the real
 * read-modify-write path without a browser.
 */
const store = vi.hoisted(() => new Map<string, unknown>());

vi.mock("wxt/browser", () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => (store.has(key) ? { [key]: store.get(key) } : {}),
        set: async (values: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(values)) {
            store.set(key, value);
          }
        },
        remove: async (key: string) => {
          store.delete(key);
        },
      },
    },
  },
}));

import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  mergeSettings,
  normalizeSettings,
  saveSettings,
} from "../lib/settings";

const WORK_PROFILE = {
  id: "work",
  name: "Work gateway",
  baseUrl: "https://work.example/v1",
  apiKey: "sk-work",
  model: "gpt-4o-mini",
};

const HOME_PROFILE = {
  id: "home",
  name: "Home",
  baseUrl: "https://home.example/v1",
  apiKey: "sk-home",
  model: "llama-3.3-70b",
};

beforeEach(() => {
  store.clear();
});

describe("settings merge and persistence", () => {
  it("keeps unrelated fields when a partial save omits them", async () => {
    await saveSettings({
      apiProfiles: [WORK_PROFILE, HOME_PROFILE],
      activeProfileId: "work",
      ollamaModel: "llama3.2",
      shortcut: "Alt+L",
      personaBio: "Indie developer",
      defaultTone: "technical",
      autoInsert: true,
    });

    const before = await loadSettings();
    const saved = await saveSettings({ uiLanguage: "ja" });

    expect(saved.uiLanguage).toBe("ja");
    expect(saved.apiProfiles).toEqual(before.apiProfiles);
    expect(saved.activeProfileId).toBe("work");
    expect(saved.ollamaModel).toBe("llama3.2");
    expect(saved.shortcut).toBe("Alt+L");
    expect(saved.personaBio).toBe("Indie developer");
    expect(saved.defaultTone).toBe("technical");
    expect(saved.autoInsert).toBe(true);

    // The write itself is merged in chrome.storage.local, not just in memory.
    expect(store.get(SETTINGS_STORAGE_KEY)).toMatchObject({
      uiLanguage: "ja",
      activeProfileId: "work",
      ollamaModel: "llama3.2",
      shortcut: "Alt+L",
    });
  });

  it("round-trips multiple custom API profiles through storage", async () => {
    const saved = await saveSettings({
      apiProfiles: [WORK_PROFILE, HOME_PROFILE],
      activeProfileId: "home",
    });

    expect(saved.apiProfiles).toEqual([WORK_PROFILE, HOME_PROFILE]);
    expect(saved.activeProfileId).toBe("home");

    const reloaded = await loadSettings();
    expect(reloaded.apiProfiles).toEqual([WORK_PROFILE, HOME_PROFILE]);
    expect(reloaded.activeProfileId).toBe("home");

    // A JSON clone (what the extension messaging boundary does) is stable too.
    const roundTripped = normalizeSettings(JSON.parse(JSON.stringify(reloaded)));
    expect(roundTripped).toEqual(reloaded);
  });

  it("preserves every default when a save touches only one control", async () => {
    const saved = await saveSettings({ personaBio: "Writes plain English" });

    expect(saved.personaBio).toBe("Writes plain English");
    expect(saved.apiProfiles).toEqual(DEFAULT_SETTINGS.apiProfiles);
    expect(saved.activeProfileId).toBe(DEFAULT_SETTINGS.activeProfileId);
    expect(saved.ollamaBaseUrl).toBe(DEFAULT_SETTINGS.ollamaBaseUrl);
    expect(saved.ollamaModel).toBe(DEFAULT_SETTINGS.ollamaModel);
    expect(saved.localModelId).toBe(DEFAULT_SETTINGS.localModelId);
    expect(saved.shortcut).toBe(DEFAULT_SETTINGS.shortcut);
    expect(saved.triggers).toEqual(DEFAULT_SETTINGS.triggers);
    expect(saved.targetLang).toBe("auto");
    expect(saved.uiLanguage).toBe("auto");
    expect(saved.nativeLang).toBe("auto");
    expect(saved.defaultTone).toBe("casual");
    expect(saved.autoInsert).toBe(false);
  });

  it("ignores undefined patch keys instead of clearing stored values", () => {
    const merged = mergeSettings(
      { ...DEFAULT_SETTINGS, ollamaModel: "qwen2.5:7b", shortcut: "Alt+L" },
      { ollamaModel: undefined, uiLanguage: "fr" },
    );

    expect(merged.ollamaModel).toBe("qwen2.5:7b");
    expect(merged.shortcut).toBe("Alt+L");
    expect(merged.uiLanguage).toBe("fr");
  });

  it("falls back to the first profile when the active id disappears", () => {
    const merged = mergeSettings(
      { apiProfiles: [WORK_PROFILE, HOME_PROFILE], activeProfileId: "home" },
      { apiProfiles: [WORK_PROFILE], activeProfileId: "home" },
    );

    expect(merged.apiProfiles).toHaveLength(1);
    expect(merged.activeProfileId).toBe(WORK_PROFILE.id);
  });
});

describe("profile defaults", () => {
  it("migrates legacy single-endpoint values into the first profile", () => {
    const migrated = normalizeSettings({
      baseUrl: "https://legacy.example/v1",
      apiKey: "sk-legacy",
      model: "legacy-model",
    });

    expect(migrated.apiProfiles).toEqual([
      {
        id: DEFAULT_PROFILE.id,
        name: DEFAULT_PROFILE.name,
        baseUrl: "https://legacy.example/v1",
        apiKey: "sk-legacy",
        model: "legacy-model",
      },
    ]);
    expect(migrated.activeProfileId).toBe(DEFAULT_PROFILE.id);
  });
});
