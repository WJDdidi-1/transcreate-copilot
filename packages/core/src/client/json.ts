import type { z } from "zod";

export interface JsonExtractionSuccess {
  ok: true;
  value: unknown;
}

export interface JsonExtractionFailure {
  ok: false;
  message: string;
}

export type JsonExtractionResult = JsonExtractionSuccess | JsonExtractionFailure;

const FENCE_PATTERN = /```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g;

function parseCandidate(candidate: string): JsonExtractionResult | undefined {
  const trimmed = candidate.trim();
  if (!trimmed) {
    return undefined;
  }
  try {
    return { ok: true, value: JSON.parse(trimmed) as unknown };
  } catch {
    return undefined;
  }
}

/** Find the matching close brace for a JSON object/array that starts at `start`. */
function findBalancedEnd(text: string, start: number): number {
  const opening = text[start];
  const closing = opening === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === opening) {
      depth += 1;
    } else if (char === closing) {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

/**
 * Extract a JSON value from model output that may be wrapped in Markdown fences,
 * preceded by prose, or followed by commentary. Tolerates all three at once.
 */
export function extractJson(text: string): JsonExtractionResult {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    return { ok: false, message: "Model returned an empty response." };
  }

  const direct = parseCandidate(trimmed);
  if (direct) {
    return direct;
  }

  FENCE_PATTERN.lastIndex = 0;
  for (const match of trimmed.matchAll(FENCE_PATTERN)) {
    const block = match[1];
    if (block === undefined) {
      continue;
    }
    const fromFence = parseCandidate(block);
    if (fromFence) {
      return fromFence;
    }
  }

  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char !== "{" && char !== "[") {
      continue;
    }
    const end = findBalancedEnd(trimmed, index);
    if (end === -1) {
      continue;
    }
    const candidate = parseCandidate(trimmed.slice(index, end + 1));
    if (candidate) {
      return candidate;
    }
  }

  return {
    ok: false,
    message: "Model response did not contain a parseable JSON object or array.",
  };
}

export interface ModelJsonError {
  kind: "invalid_json" | "invalid_shape";
  message: string;
  details?: string;
}

export type ModelJsonResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ModelJsonError };

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`)
    .join("; ");
}

function excerpt(value: string, limit = 500): string {
  return value.length <= limit ? value : `${value.slice(0, limit)}…`;
}

/** Extract JSON and validate it against a zod schema, returning structured errors. */
export function parseModelJson<T>(text: string, schema: z.ZodType<T>): ModelJsonResult<T> {
  const extracted = extractJson(text);
  if (!extracted.ok) {
    return {
      ok: false,
      error: {
        kind: "invalid_json",
        message: extracted.message,
        details: excerpt(text),
      },
    };
  }

  const parsed = schema.safeParse(extracted.value);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        kind: "invalid_shape",
        message: `Model JSON did not match the expected shape: ${formatIssues(parsed.error)}`,
        details: excerpt(JSON.stringify(extracted.value) ?? text),
      },
    };
  }

  return { ok: true, data: parsed.data };
}
