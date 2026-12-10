import {
  buildTranscreatePrompts,
  transcreateInputSchema,
  transcreateResponseSchema,
  type TranscreateInput,
  type TranscreateResponse,
} from "../prompts/transcreate.js";
import {
  buildRewritePrompts,
  rewriteInputSchema,
  rewriteResponseSchema,
  type RewriteInput,
  type RewriteResponse,
} from "../prompts/rewrite.js";
import {
  buildVibeCheckPrompts,
  vibeCheckInputSchema,
  vibeCheckResponseSchema,
  type VibeCheckInput,
  type VibeCheckResponse,
} from "../prompts/vibeCheck.js";
import { parseModelJson } from "./json.js";

export interface LlmConfig {
  /** OpenAI-compatible base URL, e.g. https://api.openai.com/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
  /**
   * Local engines such as Ollama's OpenAI-compatible endpoint need no key.
   * BYOK endpoints keep the default (`false`) and refuse to send a keyless
   * request, so a missing key is still a clear configuration error there.
   */
  allowEmptyApiKey?: boolean;
  /** Request timeout in milliseconds. Defaults to 30 seconds. */
  timeoutMs?: number;
  /** Injection seam for tests; production always uses the native fetch. */
  fetchImpl?: typeof fetch;
}

export type LlmErrorKind =
  | "config"
  | "invalid_input"
  | "network"
  | "timeout"
  | "http"
  | "invalid_response"
  | "invalid_json"
  | "invalid_shape";

export interface LlmError {
  kind: LlmErrorKind;
  message: string;
  /** HTTP status for `kind: "http"`. */
  status?: number;
  /** Response excerpt or validation detail, safe to show to the user. */
  details?: string;
  retryable?: boolean;
}

export type LlmResult<T> = { ok: true; data: T } | { ok: false; error: LlmError };

export interface ConnectionTestResult {
  model: string;
  latencyMs: number;
  reply: string;
}

export const DEFAULT_TIMEOUT_MS = 30_000;

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

interface ChatCompletionResult {
  content: string;
  model?: string;
}

interface ResolvedConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  fetchImpl: typeof fetch;
}

function excerpt(value: string, limit = 400): string {
  return value.length <= limit ? value : `${value.slice(0, limit)}…`;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/** Build `{baseUrl}/chat/completions`, tolerating a base that already includes it. */
export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function resolveConfig(config: LlmConfig): LlmResult<ResolvedConfig> {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, "");
  const apiKey = config.apiKey.trim();
  const model = config.model.trim();
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!baseUrl) {
    return {
      ok: false,
      error: { kind: "config", message: "API base URL is not configured." },
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(baseUrl);
  } catch {
    return {
      ok: false,
      error: {
        kind: "config",
        message: "API base URL is not a valid URL. Example: https://api.openai.com/v1",
      },
    };
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    return {
      ok: false,
      error: {
        kind: "config",
        message: "API base URL must use http:// or https://.",
      },
    };
  }

  if (!apiKey && !config.allowEmptyApiKey) {
    return {
      ok: false,
      error: {
        kind: "config",
        message: "API key is missing. Add your own key in the extension settings.",
      },
    };
  }

  if (!model) {
    return {
      ok: false,
      error: { kind: "config", message: "Model name is not configured." },
    };
  }

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return {
      ok: false,
      error: { kind: "config", message: "Timeout must be a positive number of milliseconds." },
    };
  }

  return {
    ok: true,
    data: {
      baseUrl,
      apiKey,
      model,
      timeoutMs,
      fetchImpl: config.fetchImpl ?? fetch,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractMessageContent(payload: unknown): string | undefined {
  if (!isRecord(payload) || !Array.isArray(payload.choices) || payload.choices.length === 0) {
    return undefined;
  }

  const choice = payload.choices[0];
  if (!isRecord(choice)) {
    return undefined;
  }

  const message = choice.message;
  if (isRecord(message)) {
    const content = message.content;
    if (typeof content === "string" && content.trim()) {
      return content;
    }
    if (Array.isArray(content)) {
      const text = content
        .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
        .join("");
      if (text.trim()) {
        return text;
      }
    }
  }

  // Some compatible servers still return the legacy completion shape.
  if (typeof choice.text === "string" && choice.text.trim()) {
    return choice.text;
  }

  return undefined;
}

function extractModel(payload: unknown): string | undefined {
  return isRecord(payload) && typeof payload.model === "string" ? payload.model : undefined;
}

function httpErrorMessage(status: number): string {
  if (status === 401 || status === 403) {
    return `The endpoint rejected the API key (HTTP ${status}). Check the key and base URL.`;
  }
  if (status === 404) {
    return "The endpoint was not found (HTTP 404). Check that the base URL points to an OpenAI-compatible API.";
  }
  if (status === 429) {
    return "The endpoint rate-limited the request (HTTP 429). Wait a moment and retry.";
  }
  if (status >= 500) {
    return `The endpoint failed with HTTP ${status}. This is usually temporary; retry.`;
  }
  return `The endpoint returned HTTP ${status}.`;
}

async function requestChatCompletion(
  config: LlmConfig,
  messages: ChatMessage[],
  options: { jsonMode: boolean; temperature?: number },
): Promise<LlmResult<ChatCompletionResult>> {
  const resolved = resolveConfig(config);
  if (!resolved.ok) {
    return resolved;
  }
  const { baseUrl, apiKey, model, timeoutMs, fetchImpl } = resolved.data;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const body: Record<string, unknown> = {
    model,
    messages,
  };
  if (options.jsonMode) {
    body.response_format = { type: "json_object" };
  }
  if (options.temperature !== undefined) {
    body.temperature = options.temperature;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  let response: Response;
  try {
    response = await fetchImpl(chatCompletionsUrl(baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      return {
        ok: false,
        error: {
          kind: "timeout",
          message: `The request timed out after ${timeoutMs} ms.`,
          retryable: true,
        },
      };
    }
    return {
      ok: false,
      error: {
        kind: "network",
        message: `Could not reach the API endpoint: ${errorMessage(error)}`,
        retryable: true,
      },
    };
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let details = "";
    try {
      details = await response.text();
    } catch {
      details = "";
    }
    return {
      ok: false,
      error: {
        kind: "http",
        message: httpErrorMessage(response.status),
        status: response.status,
        details: details ? excerpt(details) : undefined,
        retryable: response.status === 429 || response.status >= 500,
      },
    };
  }

  let payload: unknown;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    return {
      ok: false,
      error: {
        kind: "invalid_response",
        message: "The endpoint returned a response that was not valid JSON.",
        retryable: true,
      },
    };
  }

  const content = extractMessageContent(payload);
  if (!content) {
    return {
      ok: false,
      error: {
        kind: "invalid_response",
        message:
          "The endpoint response did not contain assistant text. Check that the base URL and model are OpenAI-compatible.",
        details: excerpt(JSON.stringify(payload) ?? ""),
      },
    };
  }

  return { ok: true, data: { content, model: extractModel(payload) ?? model } };
}

function mapParseError(error: {
  kind: "invalid_json" | "invalid_shape";
  message: string;
  details?: string;
}): LlmError {
  return {
    kind: error.kind,
    message: error.message,
    details: error.details,
    retryable: error.kind === "invalid_json",
  };
}

function formatZodIssues(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`)
    .join("; ");
}

/** Transcreate a native-language draft into three platform-native variants. */
export async function callTranscreate(
  config: LlmConfig,
  input: TranscreateInput,
): Promise<LlmResult<TranscreateResponse>> {
  const parsedInput = transcreateInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return {
      ok: false,
      error: {
        kind: "invalid_input",
        message: "Transcreation input is incomplete or invalid.",
        details: formatZodIssues(parsedInput.error),
      },
    };
  }

  const prompts = buildTranscreatePrompts(parsedInput.data);
  const completion = await requestChatCompletion(
    config,
    [
      { role: "system", content: prompts.system },
      { role: "user", content: prompts.user },
    ],
    { jsonMode: true, temperature: 0.8 },
  );

  if (!completion.ok) {
    return completion;
  }

  const parsed = parseModelJson(completion.data.content, transcreateResponseSchema);
  if (!parsed.ok) {
    return { ok: false, error: mapParseError(parsed.error) };
  }

  return { ok: true, data: parsed.data };
}

/** Rewrite a draft in place: three compact, field-ready variants. */
export async function callRewrite(
  config: LlmConfig,
  input: RewriteInput,
): Promise<LlmResult<RewriteResponse>> {
  const parsedInput = rewriteInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return {
      ok: false,
      error: {
        kind: "invalid_input",
        message: "Rewrite input is incomplete or invalid.",
        details: formatZodIssues(parsedInput.error),
      },
    };
  }

  const prompts = buildRewritePrompts(parsedInput.data);
  const completion = await requestChatCompletion(
    config,
    [
      { role: "system", content: prompts.system },
      { role: "user", content: prompts.user },
    ],
    { jsonMode: true, temperature: 0.8 },
  );

  if (!completion.ok) {
    return completion;
  }

  const parsed = parseModelJson(completion.data.content, rewriteResponseSchema);
  if (!parsed.ok) {
    return { ok: false, error: mapParseError(parsed.error) };
  }

  return { ok: true, data: parsed.data };
}

/** Decode vibe, subtext, slang, and 2–3 culturally safe reply angles. */
export async function callVibeCheck(
  config: LlmConfig,
  input: VibeCheckInput,
): Promise<LlmResult<VibeCheckResponse>> {
  const parsedInput = vibeCheckInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return {
      ok: false,
      error: {
        kind: "invalid_input",
        message: "Vibe check input is incomplete or invalid.",
        details: formatZodIssues(parsedInput.error),
      },
    };
  }

  const prompts = buildVibeCheckPrompts(parsedInput.data);
  const completion = await requestChatCompletion(
    config,
    [
      { role: "system", content: prompts.system },
      { role: "user", content: prompts.user },
    ],
    { jsonMode: true, temperature: 0.6 },
  );

  if (!completion.ok) {
    return completion;
  }

  const parsed = parseModelJson(completion.data.content, vibeCheckResponseSchema);
  if (!parsed.ok) {
    return { ok: false, error: mapParseError(parsed.error) };
  }

  return { ok: true, data: parsed.data };
}

/** Verify that the base URL, key, and model can complete a tiny request. */
export async function testConnection(config: LlmConfig): Promise<LlmResult<ConnectionTestResult>> {
  const startedAt = Date.now();
  const completion = await requestChatCompletion(
    config,
    [
      {
        role: "system",
        content: "You are a connectivity probe. Follow the instruction exactly and nothing else.",
      },
      {
        role: "user",
        content: "Reply with the single word: pong",
      },
    ],
    { jsonMode: false },
  );

  if (!completion.ok) {
    return completion;
  }

  return {
    ok: true,
    data: {
      model: completion.data.model ?? config.model.trim(),
      latencyMs: Date.now() - startedAt,
      reply: excerpt(completion.data.content, 120),
    },
  };
}
