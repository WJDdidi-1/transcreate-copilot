import type { LlmError, LlmResult } from "./llm.js";

/** Ollama's default OpenAI-compatible base URL. No API key is used. */
export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434/v1";

export const DEFAULT_OLLAMA_TIMEOUT_MS = 4_000;

export interface OllamaModel {
  /** The name to pass as `model` to /v1/chat/completions, e.g. `llama3.2:latest`. */
  name: string;
  size?: number;
  modifiedAt?: string;
}

export interface OllamaModelList {
  baseUrl: string;
  models: OllamaModel[];
}

export interface ListOllamaModelsOptions {
  baseUrl?: string;
  timeoutMs?: number;
  /** Injection seam for tests; production always uses the native fetch. */
  fetchImpl?: typeof fetch;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return DEFAULT_OLLAMA_BASE_URL;
  }
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

/**
 * Derive Ollama's native `/api/tags` endpoint from either its OpenAI-compatible
 * base URL (`http://localhost:11434/v1`) or the raw host.
 */
export function ollamaTagsUrl(baseUrl: string = DEFAULT_OLLAMA_BASE_URL): string {
  const normalized = normalizeBaseUrl(baseUrl);
  const url = new URL(normalized);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Ollama base URL must use http:// or https://.");
  }
  return `${url.protocol}//${url.host}/api/tags`;
}

function parseModels(payload: unknown): OllamaModel[] | undefined {
  if (!isRecord(payload) || !Array.isArray(payload.models)) {
    return undefined;
  }

  const models: OllamaModel[] = [];
  for (const entry of payload.models) {
    if (!isRecord(entry)) {
      continue;
    }
    const name =
      typeof entry.name === "string"
        ? entry.name
        : typeof entry.model === "string"
          ? entry.model
          : undefined;
    if (!name || !name.trim()) {
      continue;
    }

    models.push({
      name: name.trim(),
      size: typeof entry.size === "number" ? entry.size : undefined,
      modifiedAt: typeof entry.modified_at === "string" ? entry.modified_at : undefined,
    });
  }
  return models;
}

function networkHint(baseUrl: string): string {
  return `Ollama is not running or not reachable at ${baseUrl}. Start it with \`ollama serve\`, then retry.`;
}

/**
 * List installed local Ollama models via `/api/tags`. A missing daemon is a
 * normal, readable outcome — not a crash — because zero-key users will often
 * have Chrome AI or the web-AI bridge as their fallback.
 */
export async function listOllamaModels(
  options: ListOllamaModelsOptions = {},
): Promise<LlmResult<OllamaModelList>> {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
  const timeoutMs = options.timeoutMs ?? DEFAULT_OLLAMA_TIMEOUT_MS;

  let tagsUrl: string;
  try {
    tagsUrl = ollamaTagsUrl(baseUrl);
  } catch (error) {
    const result: LlmError = {
      kind: "config",
      message: `Ollama base URL is invalid: ${errorMessage(error)}`,
    };
    return { ok: false, error: result };
  }

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return {
      ok: false,
      error: { kind: "config", message: "Ollama timeout must be a positive number of milliseconds." },
    };
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)(tagsUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      return {
        ok: false,
        error: {
          kind: "timeout",
          message: `Ollama did not answer within ${timeoutMs} ms. ${networkHint(baseUrl)}`,
          retryable: true,
        },
      };
    }
    return {
      ok: false,
      error: {
        kind: "network",
        message: networkHint(baseUrl),
        details: errorMessage(error),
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
        message:
          response.status === 404
            ? "Ollama answered but did not expose /api/tags. Check the base URL and Ollama version."
            : `Ollama returned HTTP ${response.status}.`,
        status: response.status,
        details: details ? details.slice(0, 400) : undefined,
        retryable: response.status >= 500,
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
        message: "Ollama returned a response that was not valid JSON.",
        retryable: true,
      },
    };
  }

  const models = parseModels(payload);
  if (!models) {
    return {
      ok: false,
      error: {
        kind: "invalid_shape",
        message: "Ollama's /api/tags response did not contain a models array.",
        details: JSON.stringify(payload).slice(0, 400),
      },
    };
  }

  return { ok: true, data: { baseUrl, models } };
}
