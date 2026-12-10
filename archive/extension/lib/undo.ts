/**
 * Undo snapshots for the in-place engine.
 *
 * A textarea/input snapshot restores the exact value and selection. A
 * contenteditable snapshot restores the exact `innerHTML`, which is the only
 * way to put paragraph structure, mentions, and inline nodes back byte for
 * byte after a framework has re-rendered the field.
 */

export type UndoSnapshot =
  | {
      kind: "value";
      value: string;
      selectionStart: number;
      selectionEnd: number;
    }
  | {
      kind: "html";
      html: string;
      text: string;
    };

export function createValueSnapshot(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): UndoSnapshot {
  return {
    kind: "value",
    value,
    selectionStart: Math.max(0, Math.min(selectionStart, value.length)),
    selectionEnd: Math.max(0, Math.min(selectionEnd, value.length)),
  };
}

export function createHtmlSnapshot(html: string, text: string): UndoSnapshot {
  return { kind: "html", html, text };
}

/** The human-readable content of a snapshot, used by tests and notices. */
export function snapshotText(snapshot: UndoSnapshot): string {
  return snapshot.kind === "value" ? snapshot.value : snapshot.text;
}

/** Structural equality, including selection for value snapshots. */
export function isSameSnapshot(left: UndoSnapshot, right: UndoSnapshot): boolean {
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === "value" && right.kind === "value") {
    return (
      left.value === right.value &&
      left.selectionStart === right.selectionStart &&
      left.selectionEnd === right.selectionEnd
    );
  }
  if (left.kind === "html" && right.kind === "html") {
    return left.html === right.html;
  }
  return false;
}

/** True when an undo would actually change the field. */
export function snapshotDiffersFrom(snapshot: UndoSnapshot, currentText: string): boolean {
  return snapshotText(snapshot) !== currentText;
}

/** Turn plain text into simple paragraphs for paste/HTML fallbacks. */
export function textToParagraphHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split("\n").map(escapeHtml).join("<br>");
      return `<p>${lines}</p>`;
    })
    .join("");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
