import { browser } from "wxt/browser";

/** Where the Settings Page should scroll after the popup opens it. */
export type SettingsSection = "language" | "engines" | "persona" | "shortcuts";

export const SETTINGS_SECTION_KEY = "transcreate:settings-section";

export function isSettingsSection(value: unknown): value is SettingsSection {
  return value === "language" || value === "engines" || value === "persona" || value === "shortcuts";
}

/**
 * `openOptionsPage()` takes no fragment, so the popup leaves a one-shot marker
 * in storage. The options page consumes and clears it on mount.
 */
export async function openSettingsSection(section: SettingsSection): Promise<void> {
  try {
    await browser.storage.local.set({ [SETTINGS_SECTION_KEY]: section });
  } catch {
    // Opening settings still helps even when the marker cannot be stored.
  }
  await browser.runtime.openOptionsPage();
}

/** Read and clear the pending section marker. */
export async function takeSettingsSection(): Promise<SettingsSection | null> {
  try {
    const stored = await browser.storage.local.get(SETTINGS_SECTION_KEY);
    const value = stored[SETTINGS_SECTION_KEY];
    if (value !== undefined) {
      await browser.storage.local.remove(SETTINGS_SECTION_KEY);
    }
    if (isSettingsSection(value)) {
      return value;
    }
  } catch {
    // No marker is a normal first visit.
  }
  return null;
}
