import type { ConnectorError, ConnectorResult, FetchLike } from "./types.js";

export interface HttpOutcome<T> {
  ok: boolean;
  status: number;
  data?: T;
  raw?: string;
  error?: ConnectorError;
}

const DEFAULT_TIMEOUT_MS = 20_000;

function errorMessage(body: string, fallback: string): string {
  if (!body) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const message =
      (typeof parsed.message === "string" && parsed.message) ||
      (typeof parsed.error === "string" && parsed.error) ||
      (typeof parsed.detail === "string" && parsed.detail);
    if (message) {
      return message;
    }
    if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
      return JSON.stringify(parsed.errors);
    }
  } catch {
    // Fall through to the raw body.
  }
  return body.slice(0, 400) || fallback;
}

/** JSON request with a timeout, typed errors, and no thrown exceptions. */
export async function requestJson<T>(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<HttpOutcome<T>> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("User-Agent")) {
    headers.set("User-Agent", "transcreate-copilot/0.1");
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: {
        code: "NETWORK_ERROR",
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }

  const raw = await response.text();
  const retryAfter = response.headers.get("retry-after");

  if (!response.ok) {
    const rateLimited = response.status === 429;
    return {
      ok: false,
      status: response.status,
      raw,
      error: {
        code: rateLimited ? "RATE_LIMITED" : "HTTP_ERROR",
        message: errorMessage(raw, `${response.status} ${response.statusText}`),
        status: response.status,
        retryAfterSeconds: retryAfter ? Number(retryAfter) || undefined : undefined,
        details: raw.slice(0, 800),
      },
    };
  }

  if (raw.length === 0) {
    return { ok: true, status: response.status, data: {} as T, raw };
  }

  try {
    return { ok: true, status: response.status, data: JSON.parse(raw) as T, raw };
  } catch {
    return {
      ok: true,
      status: response.status,
      data: raw as unknown as T,
      raw,
    };
  }
}

/** Wrap a successful HTTP outcome into the connector result shape. */
export function fromHttp<T>(
  outcome: HttpOutcome<T>,
  dryRun: boolean,
): ConnectorResult<T> {
  if (!outcome.ok || outcome.data === undefined) {
    return {
      ok: false,
      dryRun,
      error:
        outcome.error ?? {
          code: "HTTP_ERROR",
          message: "Empty response body",
          status: outcome.status,
        },
    };
  }
  return { ok: true, dryRun, data: outcome.data };
}

export function missingCredentials(platform: string): ConnectorResult<never> {
  return {
    ok: false,
    dryRun: false,
    error: {
      code: "MISSING_CREDENTIALS",
      message: `${platform} credentials are not configured. Fill .env (see .env.example).`,
    },
  };
}
