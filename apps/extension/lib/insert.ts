let lastFocusedEditable: HTMLElement | null = null;

function isTextInput(element: HTMLInputElement): boolean {
  const type = element.type.toLowerCase();
  return ["text", "search", "url", "email", "tel"].includes(type) || type === "";
}

/** Remember the last page element the user was editing before opening the drawer. */
export function trackFocus(): () => void {
  const onFocusIn = (event: FocusEvent) => {
    const target = event.target;
    if (
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLInputElement && isTextInput(target)) ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      lastFocusedEditable = target;
    }
  };

  document.addEventListener("focusin", onFocusIn, true);
  return () => document.removeEventListener("focusin", onFocusIn, true);
}

function dispatchInput(element: HTMLElement, text: string): void {
  element.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      composed: true,
      inputType: "insertText",
      data: text,
    }),
  );
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Append generated text to the most recently focused text field or rich editor,
 * preserving whatever the user already typed. Returns false when no editable
 * target is available (the caller can fall back to copying).
 */
export function insertIntoFocusedEditable(text: string): boolean {
  const element =
    lastFocusedEditable?.isConnected === true
      ? lastFocusedEditable
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

  if (!element) {
    return false;
  }

  if (element instanceof HTMLTextAreaElement) {
    const existing = element.value;
    const next = existing.trim() ? `${existing.replace(/\s+$/, "")}\n\n${text}` : text;
    element.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(element, next);
    dispatchInput(element, text);
    return true;
  }

  if (element instanceof HTMLInputElement && isTextInput(element)) {
    const existing = element.value;
    const next = existing.trim() ? `${existing.replace(/\s+$/, "")}\n\n${text}` : text;
    element.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(element, next);
    dispatchInput(element, text);
    return true;
  }

  if (element.isContentEditable) {
    element.focus();
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    const prefix = element.innerText.trim() ? "\n\n" : "";
    const inserted = document.execCommand("insertText", false, `${prefix}${text}`);
    if (!inserted) {
      element.innerText = `${element.innerText.replace(/\s+$/, "")}${prefix}${text}`;
      dispatchInput(element, text);
    }
    return true;
  }

  return false;
}
