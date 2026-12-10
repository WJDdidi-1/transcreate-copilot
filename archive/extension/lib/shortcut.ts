/**
 * In-page keyboard shortcuts. The matcher lives in the content script because
 * `chrome.commands` cannot tell which composer is focused; these helpers are
 * pure so the parser and matcher are unit-tested without a browser.
 */

export interface Shortcut {
  alt: boolean;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
  /** Lower-case letter/digit, or `enter` / `space` / `tab`. */
  key: string;
}

export type ShortcutError =
  | "empty"
  | "missing_modifier"
  | "missing_key"
  | "multiple_keys"
  | "unknown_key";

export type ShortcutParseResult =
  | { ok: true; shortcut: Shortcut; label: string }
  | { ok: false; error: ShortcutError };

export const DEFAULT_SHORTCUT = "Alt+T";

const MODIFIER_ALIASES: Record<string, keyof Omit<Shortcut, "key">> = {
  alt: "alt",
  option: "alt",
  opt: "alt",
  ctrl: "ctrl",
  control: "ctrl",
  cmd: "meta",
  command: "meta",
  meta: "meta",
  win: "meta",
  super: "meta",
  shift: "shift",
};

const NAMED_KEYS: Record<string, string> = {
  enter: "enter",
  return: "enter",
  space: "space",
  spacebar: "space",
  tab: "tab",
};

function normalizeKey(raw: string): string | undefined {
  const key = raw.trim().toLowerCase();
  if (!key) {
    return undefined;
  }
  if (NAMED_KEYS[key]) {
    return NAMED_KEYS[key];
  }
  if (/^[a-z0-9]$/.test(key)) {
    return key;
  }
  return undefined;
}

/** Parse `Alt+T`, `Ctrl+Enter`, `⌘⇧K`, or `Option+L`. */
export function parseShortcut(input: string): ShortcutParseResult {
  const raw = input.trim();
  if (!raw) {
    return { ok: false, error: "empty" };
  }

  // Accept compact macOS glyphs as well as the + separated form.
  const expanded = raw
    .replace(/[⌘]/g, "Meta+")
    .replace(/[⌥]/g, "Alt+")
    .replace(/[⌃]/g, "Ctrl+")
    .replace(/[⇧]/g, "Shift+");

  const parts = expanded
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { ok: false, error: "empty" };
  }

  let alt = false;
  let ctrl = false;
  let meta = false;
  let shift = false;
  const keys: string[] = [];

  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier === "alt") {
      alt = true;
    } else if (modifier === "ctrl") {
      ctrl = true;
    } else if (modifier === "meta") {
      meta = true;
    } else if (modifier === "shift") {
      shift = true;
    } else {
      const key = normalizeKey(part);
      if (!key) {
        return { ok: false, error: "unknown_key" };
      }
      keys.push(key);
    }
  }

  if (keys.length === 0) {
    return { ok: false, error: "missing_key" };
  }
  if (keys.length > 1) {
    return { ok: false, error: "multiple_keys" };
  }
  if (!alt && !ctrl && !meta) {
    return { ok: false, error: "missing_modifier" };
  }

  const shortcut: Shortcut = { alt, ctrl, meta, shift, key: keys[0]! };
  return { ok: true, shortcut, label: formatShortcut(shortcut) };
}

export function isValidShortcut(input: string): boolean {
  return parseShortcut(input).ok;
}

const KEY_LABELS: Record<string, string> = {
  enter: "Enter",
  space: "Space",
  tab: "Tab",
};

/** Readable label: `⌥T` on macOS-flavoured input, `Alt+T` otherwise. */
export function formatShortcut(shortcut: Shortcut, style: "plain" | "mac" = "plain"): string {
  const parts: string[] = [];
  if (shortcut.ctrl) {
    parts.push("Ctrl");
  }
  if (shortcut.alt) {
    parts.push(style === "mac" ? "⌥" : "Alt");
  }
  if (shortcut.meta) {
    parts.push(style === "mac" ? "⌘" : "Meta");
  }
  if (shortcut.shift) {
    parts.push(style === "mac" ? "⇧" : "Shift");
  }
  parts.push(KEY_LABELS[shortcut.key] ?? shortcut.key.toUpperCase());
  return style === "mac" ? parts.join("") : parts.join("+");
}

interface ShortcutEvent {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  key: string;
  /** Physical key, needed because macOS Option+T reports "†" as `key`. */
  code?: string;
}

function codeKey(code: string | undefined): string | undefined {
  if (!code) {
    return undefined;
  }
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) {
    return letter[1]!.toLowerCase();
  }
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) {
    return digit[1]!;
  }
  if (code === "Enter") {
    return "enter";
  }
  if (code === "Space") {
    return "space";
  }
  if (code === "Tab") {
    return "tab";
  }
  return undefined;
}

function eventKey(key: string): string | undefined {
  if (key === " " || key === "Spacebar") {
    return "space";
  }
  if (key === "Enter") {
    return "enter";
  }
  if (key === "Tab") {
    return "tab";
  }
  return normalizeKey(key);
}

/** Exact modifier match: `Alt+T` does not fire for `Alt+Shift+T`. */
export function matchesShortcut(event: ShortcutEvent, shortcut: Shortcut): boolean {
  const key = eventKey(event.key);
  const physical = codeKey(event.code);
  const keyMatches = key === shortcut.key || physical === shortcut.key;
  return (
    keyMatches &&
    event.altKey === shortcut.alt &&
    event.ctrlKey === shortcut.ctrl &&
    event.metaKey === shortcut.meta &&
    event.shiftKey === shortcut.shift
  );
}

export function shortcutErrorKey(error: ShortcutError):
  | "settings.shortcutInvalidModifier"
  | "settings.shortcutMissingKey"
  | "settings.shortcutUnknownKey"
  | "settings.shortcutNotSaved" {
  switch (error) {
    case "missing_modifier":
      return "settings.shortcutInvalidModifier";
    case "missing_key":
      return "settings.shortcutMissingKey";
    case "unknown_key":
      return "settings.shortcutUnknownKey";
    default:
      return "settings.shortcutNotSaved";
  }
}
