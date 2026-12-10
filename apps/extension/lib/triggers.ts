import type { PlatformId, TranscreateTone } from "@transcreate/core";

/** Where a trigger sends the rewrite. `auto` means the current site. */
export type TriggerPlatform = PlatformId | "auto";

/** `default` keeps the user's configured default tone. */
export type TriggerTone = TranscreateTone | "default";

/**
 * One saved text trigger, matched only at the very end of a composer.
 * Defaults: `/tc` and `//` (current site + default tone), plus `/casual`,
 * `/tech`, and `/story` tone shortcuts.
 */
export interface TriggerRule {
  id: string;
  token: string;
  tone: TriggerTone;
  platform: TriggerPlatform;
}

export const TRIGGER_SEPARATORS = [" ", "\n"] as const;
export type TriggerSeparator = (typeof TRIGGER_SEPARATORS)[number];

export const DEFAULT_TRIGGERS: readonly TriggerRule[] = [
  { id: "tc", token: "/tc", tone: "default", platform: "auto" },
  { id: "slash", token: "//", tone: "default", platform: "auto" },
  { id: "casual", token: "/casual", tone: "casual", platform: "auto" },
  { id: "tech", token: "/tech", tone: "technical", platform: "auto" },
  { id: "story", token: "/story", tone: "storytelling", platform: "auto" },
];

const MAX_TOKEN_LENGTH = 24;

/** A token starts with `/`, is short, and contains no whitespace. */
export function isValidTriggerToken(value: string): boolean {
  const token = value.trim();
  return (
    token.length >= 1 &&
    token.length <= MAX_TOKEN_LENGTH &&
    token.startsWith("/") &&
    !/\s/.test(token)
  );
}

/** Normalize a user-typed token; returns null when it is not usable. */
export function normalizeTriggerToken(value: string): string | null {
  const token = value.trim();
  return isValidTriggerToken(token) ? token : null;
}

/** Attach the token to the end of the draft, for display and documentation. */
export function renderTrigger(rule: TriggerRule): string {
  return `${rule.token} `;
}

export interface TriggerMatch {
  rule: TriggerRule;
  /** The text before the token, with trailing whitespace removed. */
  draft: string;
  /** The separator the user typed after the token. */
  separator: TriggerSeparator;
  /** Index where the token starts inside the original text. */
  tokenIndex: number;
}

function isEscaped(text: string, tokenIndex: number): boolean {
  let backslashes = 0;
  for (let index = tokenIndex - 1; index >= 0 && text[index] === "\\"; index -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function hasBoundary(text: string, tokenIndex: number): boolean {
  if (tokenIndex === 0) {
    return true;
  }
  const previous = text[tokenIndex - 1] ?? "";
  // A URL such as https://example.com must never look like the `//` token.
  if (previous === ":") {
    return false;
  }
  // Latin words must not swallow the token ("nonsense/tc"), but CJK prose,
  // punctuation, quotes, and an even number of backslashes are fine.
  return !/[A-Za-z0-9_.\/]/.test(previous);
}

function sortByLength(rules: readonly TriggerRule[]): TriggerRule[] {
  return [...rules]
    .filter((rule) => isValidTriggerToken(rule.token))
    .sort((left, right) => right.token.length - left.token.length);
}

/**
 * Match a trigger when the user has just typed a space or Enter.
 *
 * `text` must include that separator, and the caller must already have checked
 * that the caret is at the end of the field. Tokens in the middle of a draft,
 * escaped tokens (`\/tc`), and URL-like `//` are ignored.
 */
export function matchTextTrigger(
  text: string,
  rules: readonly TriggerRule[] = DEFAULT_TRIGGERS,
): TriggerMatch | null {
  if (text.length < 2) {
    return null;
  }
  const separator = text[text.length - 1];
  if (separator !== " " && separator !== "\n") {
    return null;
  }

  const body = text.slice(0, -1);
  for (const rule of sortByLength(rules)) {
    const tokenIndex = body.length - rule.token.length;
    if (tokenIndex < 0 || !body.endsWith(rule.token)) {
      continue;
    }
    if (isEscaped(body, tokenIndex) || !hasBoundary(body, tokenIndex)) {
      continue;
    }
    const draft = body.slice(0, tokenIndex).trim();
    if (!draft) {
      continue;
    }
    return { rule, draft, separator, tokenIndex };
  }

  return null;
}

/** True when a rule with the same token already exists, ignoring `exceptId`. */
export function hasDuplicateTrigger(
  rules: readonly TriggerRule[],
  token: string,
  exceptId?: string,
): boolean {
  const normalized = token.trim();
  return rules.some((rule) => rule.id !== exceptId && rule.token === normalized);
}

function newTriggerId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to a timestamp-based id.
  }
  return `trigger-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Coerce stored triggers into a complete, unique list. Missing or malformed
 * entries fall back to the five defaults; a user who deletes every trigger
 * keeps an empty list only when storage explicitly holds `[]`.
 */
export function normalizeTriggers(value: unknown): TriggerRule[] {
  if (!Array.isArray(value)) {
    return DEFAULT_TRIGGERS.map((rule) => ({ ...rule }));
  }

  const rules: TriggerRule[] = [];
  const seen = new Set<string>();

  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const token = normalizeTriggerToken(typeof record.token === "string" ? record.token : "");
    if (!token || seen.has(token)) {
      continue;
    }
    seen.add(token);
    const tone =
      record.tone === "casual" || record.tone === "technical" || record.tone === "storytelling"
        ? record.tone
        : "default";
    const platform =
      record.platform === "reddit" ||
      record.platform === "x" ||
      record.platform === "producthunt"
        ? record.platform
        : "auto";
    rules.push({
      id: typeof record.id === "string" && record.id.trim() ? record.id : newTriggerId(),
      token,
      tone,
      platform,
    });
  }

  return rules;
}

/** Build a fresh custom rule; the caller validates the token first. */
export function createTriggerRule(token: string): TriggerRule {
  return { id: newTriggerId(), token: token.trim(), tone: "default", platform: "auto" };
}
