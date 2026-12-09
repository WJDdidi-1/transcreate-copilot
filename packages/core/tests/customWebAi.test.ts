import { describe, expect, it } from "vitest";
import {
  buildCustomWebAiUrl,
  customWebAiLabel,
  MAX_CUSTOM_WEB_AI_QUERY_LENGTH,
  normalizeCustomWebAiUrl,
} from "../src";

const prompt = "Rewrite this:\n第二行 & 100% #launch";

describe("custom web AI URL builder", () => {
  it("substitutes the URL-encoded prompt when {prompt} is present", () => {
    const result = buildCustomWebAiUrl(prompt, "https://chat.example.com/new?q={prompt}");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.includedInQuery).toBe(true);
    expect(result.url).toContain("%26");
    expect(result.url).toContain("%23");
    expect(result.url).toContain("%0A");
    expect(new URL(result.url).searchParams.get("q")).toBe(prompt);
  });

  it("opens the plain URL and leaves the prompt to the clipboard without a placeholder", () => {
    const result = buildCustomWebAiUrl(prompt, "https://chat.example.com/new");

    expect(result).toEqual({
      ok: true,
      url: "https://chat.example.com/new",
      includedInQuery: false,
    });
  });

  it("keeps existing query parameters when substituting", () => {
    const result = buildCustomWebAiUrl(
      "hello world",
      "https://example.com/chat?model=gpt-4o&lang=en&q={prompt}",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const url = new URL(result.url);
    expect(url.searchParams.get("model")).toBe("gpt-4o");
    expect(url.searchParams.get("lang")).toBe("en");
    expect(url.searchParams.get("q")).toBe("hello world");
    expect(result.includedInQuery).toBe(true);
  });

  it("keeps existing query parameters without a placeholder too", () => {
    const result = buildCustomWebAiUrl("hello", "https://example.com/chat?model=gpt-4o");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.url).toBe("https://example.com/chat?model=gpt-4o");
    expect(result.includedInQuery).toBe(false);
  });

  it("rejects invalid URLs and unsupported protocols", () => {
    expect(buildCustomWebAiUrl("hello", "")).toEqual({ ok: false, reason: "empty" });
    expect(buildCustomWebAiUrl("hello", "not a real url")).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(buildCustomWebAiUrl("hello", "https://")).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(buildCustomWebAiUrl("hello", "javascript:alert(1)")).toEqual({
      ok: false,
      reason: "unsupported_protocol",
    });
    expect(buildCustomWebAiUrl("hello", "data:text/html,hi")).toEqual({
      ok: false,
      reason: "unsupported_protocol",
    });
  });

  it("adds https:// to a bare host and normalizes", () => {
    expect(normalizeCustomWebAiUrl("example.com/chat")).toBe("https://example.com/chat");
    expect(normalizeCustomWebAiUrl("  https://example.com/chat?q={prompt}  ")).toBe(
      "https://example.com/chat?q={prompt}",
    );
    expect(normalizeCustomWebAiUrl("localhost:3000/chat")).toBe("https://localhost:3000/chat");
    expect(normalizeCustomWebAiUrl("http://localhost:3000/chat")).toBe(
      "http://localhost:3000/chat",
    );
    expect(normalizeCustomWebAiUrl("")).toBeUndefined();
  });

  it("falls back to the plain URL when the encoded prompt is too long", () => {
    const result = buildCustomWebAiUrl(
      "x".repeat(MAX_CUSTOM_WEB_AI_QUERY_LENGTH + 1),
      "https://example.com/chat?q={prompt}",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.includedInQuery).toBe(false);
    expect(result.url).toBe("https://example.com/chat");
  });

  it("derives a readable label from the name or hostname", () => {
    expect(customWebAiLabel("My assistant", "https://example.com/chat")).toBe("My assistant");
    expect(customWebAiLabel("  ", "https://www.example.com/chat")).toBe("example.com");
    expect(customWebAiLabel("", "not a url")).toBe("Custom web AI");
  });
});
