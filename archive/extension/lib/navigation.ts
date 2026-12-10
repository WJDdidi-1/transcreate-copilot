import { browser } from "wxt/browser";
import { OPTIONS_PAGE_PATH, resolveOptionsPageUrl } from "./options-url";

/** Where the Settings Page should scroll after the popup opens it. */
export type SettingsSection = "language" | "engines" | "persona" | "shortcuts";

export const SETTINGS_SECTION_KEY = "transcreate:settings-section";

/**
 * Chrome's own shortcut editor. This URL is only ever displayed or copied as
 * text: the extension must never navigate a tab to a `chrome://` page, because
 * Chrome blocks that and the user loses the settings page they were on.
 */
export const EXTENSION_SHORTCUTS_URL = "chrome://extensions/shortcuts";

export function isSettingsSection(value: unknown): value is SettingsSection {
  return value === "language" || value === "engines" || value === "persona" || value === "shortcuts";
}

/** Absolute URL of our own options page, from the extension runtime base. */
export function optionsPageUrl(): string {
  try {
    const getUrl = browser.runtime.getURL as ((path: string) => string) | undefined;
    if (typeof getUrl === "function") {
      return resolveOptionsPageUrl(getUrl("/"));
    }
  } catch {
    // Fall through to the manifest-relative path; the tab fallback will report
    // its own failure rather than sending the user to chrome://extensions.
  }
  return OPTIONS_PAGE_PATH;
}

/**
 * Open the extension's own options page.
 *
 * `browser.runtime.openOptionsPage()` is the primary path. If it is missing or
 * rejects (for example a browser that does not wire up `options_ui`), open the
 * same page in a normal tab. There is intentionally no `chrome://extensions`
 * fallback: Chrome refuses extension-initiated navigation there, and the old
 * fallback is what made the gear look broken.
 */
export async function openOptionsPage(): Promise<boolean> {
  try {
    if (typeof browser.runtime.openOptionsPage === "function") {
      await browser.runtime.openOptionsPage();
      return true;
    }
  } catch {
    // Try the explicit tab below.
  }

  try {
    const tabs = browser.tabs as typeof browser.tabs | undefined;
    if (tabs && typeof tabs.create === "function") {
      await tabs.create({ url: optionsPageUrl() });
      return true;
    }
  } catch {
    // The caller shows a save/error state; never navigate chrome:// pages.
  }

  return false;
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
  await openOptionsPage();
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
