/** Text helpers shared by the deterministic tools. No I/O and no model calls. */

export interface Match {
  /** Absolute character offset in the original text. */
  index: number;
  /** The full matched substring. */
  value: string;
  /** The first capture group when one exists, otherwise the full match. */
  group: string;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Run a global regex and return every match with its absolute offset. */
export function findAll(text: string, pattern: RegExp): Match[] {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const regex = new RegExp(pattern.source, flags);
  const matches: Match[] = [];
  for (const match of text.matchAll(regex)) {
    if (match.index === undefined) {
      continue;
    }
    matches.push({
      index: match.index,
      value: match[0],
      group: match[1] ?? match[0],
    });
  }
  return matches;
}

export function findAllLiteral(text: string, needle: string): Match[] {
  if (!needle) {
    return [];
  }
  const matches: Match[] = [];
  const haystack = text.toLowerCase();
  const lower = needle.toLowerCase();
  let from = 0;
  for (;;) {
    const index = haystack.indexOf(lower, from);
    if (index === -1) {
      break;
    }
    matches.push({ index, value: text.slice(index, index + needle.length), group: needle });
    from = index + Math.max(lower.length, 1);
  }
  return matches;
}

export function excerptAt(text: string, index: number, length = 0): string {
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + Math.max(length, 1) + 40);
  const collapsed = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${collapsed}${end < text.length ? "…" : ""}`;
}

export function wordCount(text: string): number {
  const words = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return words ? words.length : 0;
}

export function hasReadableContent(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

export function sentenceCount(text: string): number {
  const parts = text
    .split(/[.!?…。！？]+/u)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return Math.max(parts.length, 1);
}

export function countMatches(text: string, pattern: RegExp): number {
  return findAll(text, pattern).length;
}

/** Deterministic, stable ordering for audit issues. */
export function compareIssues(
  a: { index: number; ruleId: string },
  b: { index: number; ruleId: string },
): number {
  return a.index - b.index || a.ruleId.localeCompare(b.ruleId);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Remove overlapping matches, preferring the longest phrase at the same offset. */
export function dedupeOverlaps<T extends { index: number; length: number }>(matches: T[]): T[] {
  const sorted = [...matches].sort(
    (a, b) => a.index - b.index || b.length - a.length,
  );
  const kept: T[] = [];
  for (const candidate of sorted) {
    const overlaps = kept.some(
      (existing) =>
        candidate.index < existing.index + existing.length &&
        existing.index < candidate.index + candidate.length,
    );
    if (!overlaps) {
      kept.push(candidate);
    }
  }
  return kept;
}

export function percent(count: number, total: number): number {
  return total <= 0 ? 0 : count / total;
}

const NEGATION_WORDS =
  /\b(?:no|not|without|zero|never|isn['’]?t|aren['’]?t|wasn['’]?t|weren['’]?t|doesn['’]?t|don['’]?t|didn['’]?t|won['’]?t|cannot|can['’]?t|ain['’]?t)\b/iu;

/** Clause breaks stop a negation from leaking into the next claim ("No waitlist, but sign up"). */
const CLAUSE_BOUNDARY =
  /[.!?。！？,;:–—\n]|\b(?:but|yet|however|although|though|whereas)\b/giu;

/**
 * True when a negation word sits in the same clause as the match, within `maxWindow`
 * characters before it. Used for "no signup wall" versus "sign up to try it".
 */
export function isNegatedInClause(text: string, index: number, maxWindow = 40): boolean {
  if (index <= 0) {
    return false;
  }
  const window = text.slice(Math.max(0, index - maxWindow), index);
  let scoped = window;
  for (const boundary of window.matchAll(CLAUSE_BOUNDARY)) {
    if (boundary.index !== undefined) {
      scoped = window.slice(boundary.index + boundary[0].length);
    }
  }
  return NEGATION_WORDS.test(scoped);
}
