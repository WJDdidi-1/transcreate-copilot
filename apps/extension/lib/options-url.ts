/**
 * The options page is a normal extension tab (`options_ui.open_in_tab: true`).
 * `openOptionsPage()` needs the manifest entry, and the tab fallback needs the
 * absolute URL. Keeping the URL math pure makes both testable without a
 * browser, and there is deliberately no `chrome://extensions` path here.
 */
export const OPTIONS_PAGE_PATH = "options.html";

/** Resolve `options.html` against an extension base URL such as `chrome-extension://<id>/`. */
export function resolveOptionsPageUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  const withSlash = trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  return new URL(OPTIONS_PAGE_PATH, withSlash).toString();
}
