/**
 * Spans that quote or illustrate language instead of using it: straight and curly double-quoted
 * text, inline code, and Markdown blockquote lines.
 *
 * Both the audit (`packages/mcp-server`) and the zero-cost CLI scan (`scripts/deai-scan.mjs`) need
 * this judgement. It lives here, in the browser-safe core, so a draft that says
 * “this tool catches ‘thrilled to announce’” is never punished for describing the phrase it flags.
 */

export interface IllustrativeRange {
  start: number;
  end: number;
}

const ILLUSTRATIVE_PATTERNS: readonly RegExp[] = [
  /"[^"\n]{1,400}"/gu,
  /“[^”\n]{1,400}”/gu,
  /`[^`\n]{1,400}`/gu,
];

export function findIllustrativeRanges(text: string): IllustrativeRange[] {
  const ranges: IllustrativeRange[] = [];
  const add = (start: number, end: number): void => {
    if (end > start) {
      ranges.push({ start, end });
    }
  };

  for (const pattern of ILLUSTRATIVE_PATTERNS) {
    pattern.lastIndex = 0;
    for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
      add(match.index, match.index + match[0].length);
    }
  }

  let offset = 0;
  for (const line of text.split("\n")) {
    if (/^[ \t]*>/u.test(line)) {
      add(offset, offset + line.length);
    }
    offset += line.length + 1;
  }

  return ranges;
}

/** True when `[start, end)` overlaps any illustrative span. */
export function isInIllustrativeRange(
  start: number,
  end: number,
  ranges: readonly IllustrativeRange[],
): boolean {
  return ranges.some((range) => start < range.end && range.start < end);
}
