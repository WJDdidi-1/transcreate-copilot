import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_OLLAMA_BASE_URL,
  listOllamaModels,
  ollamaTagsUrl,
} from "../src";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("ollamaTagsUrl", () => {
  it("derives /api/tags from the default OpenAI-compatible base URL", () => {
    expect(ollamaTagsUrl()).toBe("http://localhost:11434/api/tags");
    expect(ollamaTagsUrl(DEFAULT_OLLAMA_BASE_URL)).toBe("http://localhost:11434/api/tags");
  });

  it("strips /v1, paths, and trailing slashes", () => {
    expect(ollamaTagsUrl("http://127.0.0.1:11434/v1/")).toBe("http://127.0.0.1:11434/api/tags");
    expect(ollamaTagsUrl("https://ollama.example.com/openai/v1")).toBe(
      "https://ollama.example.com/api/tags",
    );
  });

  it("adds http:// to a bare host and rejects non-http protocols", () => {
    expect(ollamaTagsUrl("localhost:11434/v1")).toBe("http://localhost:11434/api/tags");
    expect(() => ollamaTagsUrl("file:///tmp/ollama")).toThrow();
  });
});

describe("listOllamaModels", () => {
  it("lists installed models from /api/tags with no API key", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        models: [
          { name: "llama3.2:latest", size: 2_019_393_189, modified_at: "2026-01-01T00:00:00Z" },
          { name: "qwen2.5:7b" },
          { model: "legacy-shape:1b" },
          { name: "" },
          "not-a-model",
        ],
      }),
    );

    const result = await listOllamaModels({
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.baseUrl).toBe(DEFAULT_OLLAMA_BASE_URL);
      expect(result.data.models.map((model) => model.name)).toEqual([
        "llama3.2:latest",
        "qwen2.5:7b",
        "legacy-shape:1b",
      ]);
      expect(result.data.models[0]?.size).toBe(2_019_393_189);
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/api/tags");
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("honors a custom base URL and returns an empty list when nothing is installed", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ models: [] }));

    const result = await listOllamaModels({
      baseUrl: "http://127.0.0.1:11434/v1",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.models).toEqual([]);
    }
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      "http://127.0.0.1:11434/api/tags",
    );
  });

  it("returns a readable 'Ollama not running' hint instead of crashing", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed: ECONNREFUSED");
    });

    const result = await listOllamaModels({
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("network");
      expect(result.error.message).toContain("Ollama is not running");
      expect(result.error.message).toContain("ollama serve");
      expect(result.error.details).toContain("ECONNREFUSED");
    }
  });

  it("reports HTTP failures and retryability", async () => {
    const fetchMock = vi.fn(async () => new Response("boom", { status: 503 }));

    const result = await listOllamaModels({
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("http");
      expect(result.error.status).toBe(503);
      expect(result.error.retryable).toBe(true);
    }
  });

  it("rejects malformed responses and invalid URLs with typed errors", async () => {
    const shapeMock = vi.fn(async () => jsonResponse({ nope: true }));
    const shapeResult = await listOllamaModels({
      fetchImpl: shapeMock as unknown as typeof fetch,
    });
    expect(shapeResult.ok).toBe(false);
    if (!shapeResult.ok) {
      expect(shapeResult.error.kind).toBe("invalid_shape");
    }

    const invalidResult = await listOllamaModels({ baseUrl: "not a url" });
    expect(invalidResult.ok).toBe(false);
    if (!invalidResult.ok) {
      expect(invalidResult.error.kind).toBe("config");
    }
  });
});
