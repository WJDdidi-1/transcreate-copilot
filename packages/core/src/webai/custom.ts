/**
 * Custom "bring your own web AI" target.
 *
 * The user supplies a URL template. When it contains `{prompt}`, the fully
 * encoded super prompt is substituted into the URL. When it does not, the
 * extension copies the full prompt to the clipboard and opens the plain URL.
 *
 * Pure TypeScript so it can be shared with the tests and the extension.
 */

/** Same browser/provider safety cap as the built-in web-AI targets. */
export const MAX_CUSTOM_WEB_AI_QUERY_LENGTH = 6_000;

export const CUSTOM_WEB_AI_PLACEHOLDER = "{prompt}";

export type CustomWebAiUrlResult =
  | {
      ok: true;
      url: string;
      /** True only when the prompt itself was substituted into the URL. */
      includedInQuery: boolean;
    }
  | {
      ok: false;
      reason: "empty" | "invalid" | "unsupported_protocol";
    };

/**
 * Normalize a user-typed URL: trim, add `https://` when no scheme was typed,
 * and reject anything that is not plain HTTP(S). Returns `undefined` for
 * invalid input.
 */
export function normalizeCustomWebAiUrl(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) {
    return undefined;
  }

  if (hasUnsupportedScheme(trimmed)) {
    return undefined;
  }

  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return undefined;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return undefined;
  }
  if (!url.hostname || (url.hostname !== "localhost" && !url.hostname.includes("."))) {
    return undefined;
  }

  return url.toString();
}

const UNSUPPORTED_SCHEME = /^(javascript|data|vbscript|file|chrome|about):/i;

function hasUnsupportedScheme(input: string): boolean {
  if (UNSUPPORTED_SCHEME.test(input)) {
    return true;
  }
  const explicit = /^([a-z][a-z\d+.-]*):\/\//i.exec(input)?.[1]?.toLowerCase();
  return explicit !== undefined && explicit !== "http" && explicit !== "https";
}

function withoutPlaceholder(template: string): string {
  return template
    // Drop a query parameter whose entire value was the placeholder.
    .replace(/[?&][^?&=#]*=\{prompt\}/g, "")
    .replaceAll(CUSTOM_WEB_AI_PLACEHOLDER, "")
    .replace(/[?&]+$/, "")
    .replace(/[?&]{2,}/g, "&");
}

/**
 * Build the URL to open for a custom web-AI target.
 *
 * - `{prompt}` present → substitute `encodeURIComponent(prompt)`.
 * - No placeholder → return the normalized URL and let the caller copy the
 *   prompt to the clipboard.
 * - Existing query parameters survive in both cases.
 * - URLs over the safety cap fall back to the plain URL (clipboard path).
 */
export function buildCustomWebAiUrl(
  prompt: string,
  urlTemplate: string,
): CustomWebAiUrlResult {
  if (hasUnsupportedScheme(urlTemplate.trim())) {
    return { ok: false, reason: "unsupported_protocol" };
  }

  const normalized = normalizeCustomWebAiUrl(urlTemplate);
  if (!normalized) {
    return { ok: false, reason: urlTemplate.trim() ? "invalid" : "empty" };
  }

  if (!normalized.includes(CUSTOM_WEB_AI_PLACEHOLDER)) {
    return { ok: true, url: normalized, includedInQuery: false };
  }

  const encoded = encodeURIComponent(prompt);
  if (encoded.length > MAX_CUSTOM_WEB_AI_QUERY_LENGTH) {
    return { ok: true, url: withoutPlaceholder(normalized), includedInQuery: false };
  }

  const substituted = normalized.replaceAll(CUSTOM_WEB_AI_PLACEHOLDER, encoded);

  try {
    // A substituted prompt must not be able to break the URL structure.
    new URL(substituted);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  return { ok: true, url: substituted, includedInQuery: true };
}

/** A short label for a custom target: the user's name, else the hostname. */
export function customWebAiLabel(name: string, urlTemplate: string): string {
  const trimmed = name.trim();
  if (trimmed) {
    return trimmed;
  }
  const normalized = normalizeCustomWebAiUrl(urlTemplate);
  if (!normalized) {
    return "Custom web AI";
  }
  try {
    return new URL(normalized).hostname.replace(/^www\./, "");
  } catch {
    return "Custom web AI";
  }
}
