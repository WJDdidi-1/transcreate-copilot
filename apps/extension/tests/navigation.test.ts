import { describe, expect, it } from "vitest";
import { OPTIONS_PAGE_PATH, resolveOptionsPageUrl } from "../lib/options-url";

describe("options page URL resolution", () => {
  it("resolves options.html against the extension base with or without a slash", () => {
    expect(resolveOptionsPageUrl("chrome-extension://abcdef")).toBe(
      "chrome-extension://abcdef/options.html",
    );
    expect(resolveOptionsPageUrl("chrome-extension://abcdef/")).toBe(
      "chrome-extension://abcdef/options.html",
    );
    expect(resolveOptionsPageUrl("  chrome-extension://abcdef/  ")).toBe(
      "chrome-extension://abcdef/options.html",
    );
  });

  it("stays on the extension origin instead of a chrome:// page", () => {
    const url = resolveOptionsPageUrl("chrome-extension://abcdef/");

    expect(OPTIONS_PAGE_PATH).toBe("options.html");
    expect(url.startsWith("chrome-extension://")).toBe(true);
    expect(url.endsWith("/options.html")).toBe(true);
    expect(url).not.toContain("chrome://extensions");
  });
});
