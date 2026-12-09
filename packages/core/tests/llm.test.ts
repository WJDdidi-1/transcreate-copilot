import { describe, expect, it, vi } from "vitest";
import {
  callTranscreate,
  callVibeCheck,
  chatCompletionsUrl,
  testConnection,
  type LlmConfig,
  type TranscreateInput,
} from "../src";

const baseConfig: LlmConfig = {
  baseUrl: "https://api.example.com/v1/",
  apiKey: "sk-test-key",
  model: "gpt-test",
  timeoutMs: 1_000,
};

const transcreateInput: TranscreateInput = {
  sourceText: "我们的产品终于上线了，快来试试！",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit",
  tone: "casual",
};

const transcreateFixture = {
  variants: [
    { label: "Story", text: "I built this because...", whyItWorks: "Concrete and personal." },
    { label: "Teardown", text: "What worked and what did not...", whyItWorks: "Evidence-first." },
    { label: "Question", text: "How do you handle...", whyItWorks: "Invites peers." },
  ],
  culturalWarnings: ["The launch phrasing sounds promotional on Reddit."],
  detectedAiCliches: [
    { phrase: "终于上线了", explanation: "Literal launch announcement; natives lead with the problem." },
  ],
};

const vibeFixture = {
  vibe: "Warm but skeptical.",
  subtext: "They want proof, not a pitch.",
  slangAndSubtext: [{ term: "mid", meaning: "mediocre", nuance: "mildly dismissive" }],
  replyAngles: [
    { label: "Direct", text: "fair — here's the part that isn't mid", whyItWorks: "Plays along." },
    { label: "Curious", text: "what would make it useful for you?", whyItWorks: "Invites specifics." },
  ],
};

function completion(content: string, model = "gpt-test") {
  return {
    id: "chatcmpl-test",
    object: "chat.completion",
    model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  return vi.fn((input: RequestInfo | URL, init?: RequestInit) => impl(String(input), init ?? {}));
}

function configWith(fetchMock: ReturnType<typeof mockFetch>, overrides: Partial<LlmConfig> = {}) {
  return { ...baseConfig, fetchImpl: fetchMock as unknown as typeof fetch, ...overrides } satisfies LlmConfig;
}

describe("chatCompletionsUrl", () => {
  it("appends the endpoint and normalizes trailing slashes", () => {
    expect(chatCompletionsUrl("https://api.openai.com/v1")).toBe(
      "https://api.openai.com/v1/chat/completions",
    );
    expect(chatCompletionsUrl("https://api.openai.com/v1///")).toBe(
      "https://api.openai.com/v1/chat/completions",
    );
  });

  it("does not double-append a full endpoint", () => {
    expect(chatCompletionsUrl("https://api.example.com/chat/completions")).toBe(
      "https://api.example.com/chat/completions",
    );
  });
});

describe("callTranscreate", () => {
  it("sends an OpenAI-compatible request and returns validated variants", async () => {
    const fetchMock = mockFetch(async () => jsonResponse(completion(JSON.stringify(transcreateFixture))));

    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.variants).toHaveLength(3);
      expect(result.data.detectedAiCliches[0]?.phrase).toBe("终于上线了");
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0];
    expect(call).toBeDefined();
    const [url, init] = call as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test-key");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");

    const body = JSON.parse(String(init.body)) as {
      model: string;
      messages: { role: string; content: string }[];
      response_format: { type: string };
    };
    expect(body.model).toBe("gpt-test");
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0]?.content).toContain("TransCreate Copilot");
    expect(body.messages[1]?.content).toContain(transcreateInput.sourceText);
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("accepts JSON wrapped in a markdown fence with leading prose", async () => {
    const wrapped = `Here is the JSON:\n\`\`\`json\n${JSON.stringify(transcreateFixture)}\n\`\`\`\nDone.`;
    const fetchMock = mockFetch(async () => jsonResponse(completion(wrapped)));

    const result = await callTranscreate(configWith(fetchMock), transcreateInput);
    expect(result.ok).toBe(true);
  });

  it("surfaces an HTTP error with status and details", async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse({ error: { message: "invalid api key" } }, 401),
    );

    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("http");
      expect(result.error.status).toBe(401);
      expect(result.error.message).toContain("rejected the API key");
      expect(result.error.details).toContain("invalid api key");
      expect(result.error.retryable).toBe(false);
    }
  });

  it("marks server failures as retryable", async () => {
    const fetchMock = mockFetch(async () => new Response("upstream exploded", { status: 503 }));
    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("http");
      expect(result.error.status).toBe(503);
      expect(result.error.retryable).toBe(true);
    }
  });

  it("distinguishes a timeout from other network failures", async () => {
    const fetchMock = mockFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        }),
    );

    const result = await callTranscreate(configWith(fetchMock, { timeoutMs: 10 }), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("timeout");
      expect(result.error.message).toContain("timed out after 10 ms");
      expect(result.error.retryable).toBe(true);
    }
  });

  it("returns a network error when fetch itself rejects", async () => {
    const fetchMock = mockFetch(async () => {
      throw new TypeError("fetch failed: ENOTFOUND");
    });
    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("network");
      expect(result.error.message).toContain("ENOTFOUND");
    }
  });

  it("returns invalid_json for model prose without JSON", async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse(completion("I'm sorry, I can't produce that output.")),
    );
    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid_json");
      expect(result.error.details).toContain("I'm sorry");
    }
  });

  it("returns invalid_shape for JSON with the wrong variant count", async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse(
        completion(
          JSON.stringify({
            ...transcreateFixture,
            variants: transcreateFixture.variants.slice(0, 2),
          }),
        ),
      ),
    );
    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid_shape");
      expect(result.error.message).toContain("variants");
    }
  });

  it("returns invalid_response when the API envelope is not JSON", async () => {
    const fetchMock = mockFetch(async () => new Response("<html>bad gateway</html>", { status: 200 }));
    const result = await callTranscreate(configWith(fetchMock), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid_response");
    }
  });

  it("refuses to call the API without a key", async () => {
    const fetchMock = mockFetch(async () => jsonResponse(completion("{}")));
    const result = await callTranscreate(configWith(fetchMock, { apiKey: "  " }), transcreateInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("config");
      expect(result.error.message).toContain("API key");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows keyless local endpoints such as Ollama when explicitly enabled", async () => {
    const fetchMock = mockFetch(async () => jsonResponse(completion(JSON.stringify(transcreateFixture))));

    const result = await callTranscreate(
      configWith(fetchMock, { apiKey: "", allowEmptyApiKey: true }),
      transcreateInput,
    );

    expect(result.ok).toBe(true);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("rejects invalid input before calling the API", async () => {
    const fetchMock = mockFetch(async () => jsonResponse(completion("{}")));
    const result = await callTranscreate(configWith(fetchMock), {
      ...transcreateInput,
      sourceText: "   ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid_input");
      expect(result.error.details).toContain("sourceText");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("callVibeCheck", () => {
  it("returns decoded slang and reply angles", async () => {
    const fetchMock = mockFetch(async () => jsonResponse(completion(JSON.stringify(vibeFixture))));

    const result = await callVibeCheck(configWith(fetchMock), {
      foreignText: "ngl the demo slaps but the pricing is mid",
      targetPlatform: "x",
      nativeLang: "Simplified Chinese",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.replyAngles).toHaveLength(2);
      expect(result.data.slangAndSubtext[0]?.term).toBe("mid");
    }

    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as {
      messages: { content: string }[];
    };
    expect(body.messages[1]?.content).toContain("Simplified Chinese");
    expect(body.messages[1]?.content).toContain("ngl the demo slaps");
  });
});

describe("testConnection", () => {
  it("sends a minimal probe and reports model and latency", async () => {
    const fetchMock = mockFetch(async () => jsonResponse(completion("pong", "gpt-probe")));

    const result = await testConnection(configWith(fetchMock));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.reply).toBe("pong");
      expect(result.data.model).toBe("gpt-probe");
      expect(result.data.latencyMs).toBeGreaterThanOrEqual(0);
    }

    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as {
      messages: { content: string }[];
      response_format?: unknown;
    };
    expect(body.response_format).toBeUndefined();
    expect(body.messages[1]?.content).toContain("pong");
  });
});
