import {
  createHtmlSnapshot,
  createValueSnapshot,
  textToParagraphHtml,
  type UndoSnapshot,
} from "./undo";

export type SupportedEditable = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

let lastFocusedEditable: SupportedEditable | null = null;

function isTextInput(element: HTMLInputElement): boolean {
  const type = element.type.toLowerCase();
  return type === "text" || type === "search" || type === "";
}

/** The in-place engine supports textareas, text/search inputs, and rich editors. */
export function isSupportedEditable(element: Element | null): element is SupportedEditable {
  if (!element) {
    return false;
  }
  if (element instanceof HTMLTextAreaElement) {
    return true;
  }
  if (element instanceof HTMLInputElement) {
    return isTextInput(element);
  }
  return element instanceof HTMLElement && element.isContentEditable;
}

/** Remember the last page element the user was editing before opening the drawer. */
export function trackFocus(): () => void {
  const onFocusIn = (event: FocusEvent) => {
    const target = event.target;
    if (target instanceof Element && isSupportedEditable(target)) {
      lastFocusedEditable = target;
    }
  };

  document.addEventListener("focusin", onFocusIn, true);
  return () => document.removeEventListener("focusin", onFocusIn, true);
}

export function focusedEditable(): SupportedEditable | null {
  const active = document.activeElement;
  if (active instanceof Element && isSupportedEditable(active)) {
    return active;
  }
  return null;
}

export function lastTrackedEditable(): SupportedEditable | null {
  return lastFocusedEditable?.isConnected === true ? lastFocusedEditable : null;
}

export function setLastTrackedEditable(element: SupportedEditable | null): void {
  lastFocusedEditable = element;
}

export function readEditableText(element: SupportedEditable): string {
  if (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement && isTextInput(element))
  ) {
    return element.value;
  }
  return element.innerText;
}

function placeCaretAtEnd(element: SupportedEditable): void {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    const end = element.value.length;
    try {
      element.setSelectionRange(end, end);
    } catch {
      // Some controlled inputs reject selection changes until React updates.
    }
    return;
  }

  const selection = window.getSelection();
  if (!selection) {
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function selectAllContents(element: SupportedEditable): void {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    element.setSelectionRange(0, element.value.length);
    return;
  }
  const selection = window.getSelection();
  if (!selection) {
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.removeAllRanges();
  selection.addRange(range);
}

function dispatchBeforeInput(
  element: HTMLElement,
  text: string,
  cancelable = true,
): void {
  try {
    element.dispatchEvent(
      new InputEvent("beforeinput", {
        bubbles: true,
        composed: true,
        cancelable,
        inputType: "insertText",
        data: text,
      }),
    );
  } catch {
    // Older engines may not construct InputEvent; the input event still fires.
  }
}

function dispatchInput(element: HTMLElement, text: string): void {
  try {
    element.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        composed: true,
        inputType: "insertText",
        data: text,
      }),
    );
  } catch {
    element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  }
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function setNativeValue(
  element: HTMLTextAreaElement | HTMLInputElement,
  value: string,
): void {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
}

function replaceRichText(element: HTMLElement, text: string): void {
  let inserted = false;
  try {
    inserted = document.execCommand("insertText", false, text);
  } catch {
    inserted = false;
  }

  const current = readEditableText(element).replace(/\s+/g, " ").trim();
  const expected = text.replace(/\s+/g, " ").trim();
  if (inserted && current === expected) {
    return;
  }

  // Framework-friendly fallback: a paste event carries both plain text and
  // simple paragraphs, which Draft.js, Lexical, and native editors understand.
  try {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    data.setData("text/html", textToParagraphHtml(text));
    const paste = new ClipboardEvent("paste", {
      bubbles: true,
      composed: true,
      cancelable: true,
      clipboardData: data,
    });
    element.dispatchEvent(paste);
  } catch {
    // DataTransfer/ClipboardEvent is unavailable; use the direct DOM path.
  }

  const afterPaste = readEditableText(element).replace(/\s+/g, " ").trim();
  if (afterPaste !== expected) {
    element.innerHTML = textToParagraphHtml(text);
  }
}

/**
 * Replace the complete contents of a supported field.
 *
 * Textareas and inputs use select-all + `execCommand("insertText")`, then a
 * native value setter when a controlled editor ignores the command. Rich
 * editors get `insertText`, a simulated paste event, and finally a direct
 * paragraph write. Every path dispatches beforeinput/input/change so React,
 * Draft.js, and Lexical update state and enable their send buttons.
 */
export function replaceEditableText(element: SupportedEditable, text: string): boolean {
  element.focus({ preventScroll: true });

  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    dispatchBeforeInput(element, text);
    selectAllContents(element);
    let inserted = false;
    try {
      inserted = document.execCommand("insertText", false, text);
    } catch {
      inserted = false;
    }
    if (!inserted || element.value !== text) {
      setNativeValue(element, text);
    }
    placeCaretAtEnd(element);
  } else {
    selectAllContents(element);
    replaceRichText(element, text);
    // A rich editor such as Lexical already handled the mutation. Dispatch
    // beforeinput afterwards as a non-cancelable notification so its own
    // beforeinput handler cannot insert the text a second time.
    dispatchBeforeInput(element, text, false);
    placeCaretAtEnd(element);
  }

  dispatchInput(element, text);
  placeCaretAtEnd(element);
  return true;
}

/** Capture the exact state needed for Undo, before any replacement. */
export function captureUndoSnapshot(element: SupportedEditable): UndoSnapshot {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    return createValueSnapshot(
      element.value,
      element.selectionStart ?? element.value.length,
      element.selectionEnd ?? element.value.length,
    );
  }
  return createHtmlSnapshot(element.innerHTML, element.innerText);
}

/** Put the field back exactly as it was, including selection or inner HTML. */
export function restoreUndoSnapshot(
  element: SupportedEditable,
  snapshot: UndoSnapshot,
): boolean {
  if (!element.isConnected) {
    return false;
  }

  element.focus({ preventScroll: true });
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    if (snapshot.kind !== "value") {
      return false;
    }
    dispatchBeforeInput(element, snapshot.value);
    setNativeValue(element, snapshot.value);
    dispatchInput(element, snapshot.value);
    try {
      element.setSelectionRange(snapshot.selectionStart, snapshot.selectionEnd);
    } catch {
      // The selection may be rejected by a controlled input; the value is exact.
    }
    return true;
  }

  if (snapshot.kind !== "html") {
    return false;
  }
  element.innerHTML = snapshot.html;
  dispatchBeforeInput(element, snapshot.text, false);
  dispatchInput(element, snapshot.text);
  placeCaretAtEnd(element);
  return true;
}

/**
 * Append generated text to the most recently focused field or rich editor,
 * preserving whatever the user already typed. Used by the drawer/vibe insert
 * actions, which share the in-place injection engine.
 */
export function insertIntoFocusedEditable(text: string): boolean {
  const element =
    lastTrackedEditable() ??
    focusedEditable() ??
    (document.activeElement instanceof Element && isSupportedEditable(document.activeElement)
      ? document.activeElement
      : null);

  if (!element) {
    return false;
  }

  const existing = readEditableText(element);
  const next = existing.trim() ? `${existing.replace(/\s+$/, "")}\n\n${text}` : text;
  return replaceEditableText(element, next);
}

/** Read the text before the caret, for end-of-field trigger matching. */
export function textBeforeCaret(element: SupportedEditable): string {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    const end = element.selectionEnd ?? element.value.length;
    return element.value.slice(0, end);
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return readEditableText(element);
  }
  const range = selection.getRangeAt(0);
  if (!element.contains(range.endContainer)) {
    return readEditableText(element);
  }
  const before = document.createRange();
  before.selectNodeContents(element);
  before.setEnd(range.endContainer, range.endOffset);
  return before.toString();
}

/** True when the caret sits at the very end of the field. */
export function isCaretAtEnd(element: SupportedEditable): boolean {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    return (element.selectionEnd ?? 0) >= element.value.length;
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return false;
  }
  const range = selection.getRangeAt(0);
  if (!element.contains(range.endContainer)) {
    return false;
  }
  const after = document.createRange();
  after.selectNodeContents(element);
  after.setStart(range.endContainer, range.endOffset);
  return after.toString().length === 0;
}
