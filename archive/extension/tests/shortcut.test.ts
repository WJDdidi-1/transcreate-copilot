import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHORTCUT,
  formatShortcut,
  isValidShortcut,
  matchesShortcut,
  parseShortcut,
  shortcutErrorKey,
} from "../lib/shortcut";

describe("shortcut parsing", () => {
  it("accepts the default and common combinations", () => {
    for (const input of ["Alt+T", "Ctrl+Enter", "Alt+L", "Meta+Shift+K", "⌥T", "⌘⇧K"]) {
      expect(parseShortcut(input).ok, input).toBe(true);
    }
    expect(parseShortcut(DEFAULT_SHORTCUT).ok).toBe(true);
  });

  it("normalizes aliases and produces a readable label", () => {
    const parsed = parseShortcut("Option+Shift+T");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.shortcut).toEqual({ alt: true, ctrl: false, meta: false, shift: true, key: "t" });
      expect(parsed.label).toBe("Alt+Shift+T");
      expect(formatShortcut(parsed.shortcut, "mac")).toBe("⌥⇧T");
    }
  });

  it("rejects invalid combinations with specific errors", () => {
    expect(parseShortcut("")).toEqual({ ok: false, error: "empty" });
    expect(parseShortcut("T")).toEqual({ ok: false, error: "missing_modifier" });
    expect(parseShortcut("Shift+T")).toEqual({ ok: false, error: "missing_modifier" });
    expect(parseShortcut("Alt")).toEqual({ ok: false, error: "missing_key" });
    expect(parseShortcut("Alt+T+K")).toEqual({ ok: false, error: "multiple_keys" });
    expect(parseShortcut("Alt+F1")).toEqual({ ok: false, error: "unknown_key" });
    expect(isValidShortcut("Alt+F1")).toBe(false);
    expect(isValidShortcut("Alt+T")).toBe(true);
  });

  it("maps every error to an i18n message key", () => {
    expect(shortcutErrorKey("missing_modifier")).toBe("settings.shortcutInvalidModifier");
    expect(shortcutErrorKey("missing_key")).toBe("settings.shortcutMissingKey");
    expect(shortcutErrorKey("unknown_key")).toBe("settings.shortcutUnknownKey");
    expect(shortcutErrorKey("multiple_keys")).toBe("settings.shortcutNotSaved");
  });
});

describe("shortcut matching", () => {
  const shortcut = { alt: true, ctrl: false, meta: false, shift: false, key: "t" };
  const event = (overrides: Record<string, unknown> = {}) => ({
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    key: "t",
    ...overrides,
  });

  it("requires the exact modifiers", () => {
    expect(matchesShortcut(event({ altKey: true }), shortcut)).toBe(true);
    expect(matchesShortcut(event({ altKey: true, key: "†", code: "KeyT" }), shortcut)).toBe(true);
    expect(matchesShortcut(event({ altKey: true, shiftKey: true }), shortcut)).toBe(false);
    expect(matchesShortcut(event(), shortcut)).toBe(false);
    expect(matchesShortcut(event({ altKey: true, ctrlKey: true }), shortcut)).toBe(false);
  });

  it("normalizes Enter and Space", () => {
    const enter = { alt: false, ctrl: true, meta: false, shift: false, key: "enter" };
    expect(matchesShortcut(event({ ctrlKey: true, key: "Enter" }), enter)).toBe(true);
    const space = { alt: true, ctrl: false, meta: false, shift: false, key: "space" };
    expect(matchesShortcut(event({ altKey: true, key: " " }), space)).toBe(true);
  });
});
