import type { z } from "zod";
import {
  buildTranscreatePrompts,
  transcreateInputSchema,
  transcreateResponseSchema,
  type TranscreateInput,
  type TranscreateResponse,
} from "../prompts/transcreate.js";
import { buildCompactRewritePrompt } from "../prompts/compact.js";
import {
  rewriteInputSchema,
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
import { GARBLED_OUTPUT_NOTICE, isGarbledOutput } from "../quality/garbled.js";
import { parseModelJson } from "./json.js";

/**
 * Minimal structural types for Chrome's built-in AI `LanguageModel` API.
 *
 * Chrome has shipped both a global `LanguageModel` and `self.ai.languageModel`,
 * so `getBrowserAiModel` accepts either. Nothing here touches the DOM API
 * directly; callers inject the global from the extension's background worker.
 */
export type BrowserAiAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unknown";

export interface BrowserAiCreateOptions {
  initialPrompts?: { role: "system" | "user"; content: string }[];
  monitor?: (monitor: unknown) => void;
}

export interface BrowserAiSession {
  prompt: (input: string) => Promise<string>;
  destroy?: () => void | Promise<void>;
}

export interface BrowserAiModelApi {
  availability?: () => Promise<unknown> | unknown;
  capabilities?: () => Promise<unknown> | unknown;
  create: (options?: BrowserAiCreateOptions) => Promise<BrowserAiSession>;
}

export interface BrowserAiStatus {
  availability: BrowserAiAvailability;
  message: string;
}

export type BrowserAiFailureCode =
  | "unavailable"
  | "downloadable"
  | "downloading"
  | "timeout"
  | "error"
  | "garbled"
  | "invalid_json"
  | "invalid_shape";

export interface BrowserAiFailure {
  ok: false;
  code: BrowserAiFailureCode;
  /** Readable reason, safe to show as a fallback note in the UI. */
  reason: string;
}

export type BrowserAiResult<T> = { ok: true; data: T } | BrowserAiFailure;

export const DEFAULT_BROWSER_AI_TIMEOUT_MS = 60_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function isModelApi(value: unknown): value is BrowserAiModelApi {
  return isRecord(value) && typeof value["create"] === "function";
}

/**
 * Feature-detect the built-in AI model API from a scope such as `globalThis`
 * (the background service worker) or a fake object in tests.
 */
export function getBrowserAiModel(scope: unknown = globalThis): BrowserAiModelApi | undefined {
  if (!isRecord(scope)) {
    return undefined;
  }

  const direct = scope["LanguageModel"];
  if (isModelApi(direct)) {
    return direct;
  }

  const ai = scope["ai"];
  if (isRecord(ai)) {
    const legacy = ai["languageModel"];
    if (isModelApi(legacy)) {
      return legacy;
    }
  }

  return undefined;
}

function normalizeAvailability(value: unknown): BrowserAiAvailability {
  if (typeof value !== "string") {
    return "unknown";
  }
  switch (value.toLowerCase()) {
    case "available":
    case "readily":
      return "available";
    case "downloadable":
    case "after-download":
      return "downloadable";
    case "downloading":
      return "downloading";
    case "unavailable":
    case "no":
      return "unavailable";
    default:
      return "unknown";
  }
}

function statusMessage(availability: BrowserAiAvailability): string {
  switch (availability) {
    case "available":
      return "Chrome built-in AI is ready for on-device generation.";
    case "downloadable":
      return "Chrome built-in AI is supported but its model is not downloaded yet. Open chrome://components, find the on-device model, and download it, or continue with another engine.";
    case "downloading":
      return "Chrome built-in AI is still downloading its model. Try again when it finishes, or continue with another engine.";
    case "unavailable":
      return "Chrome built-in AI is not available in this browser, so the extension will use another engine.";
    case "unknown":
      return "Chrome built-in AI support could not be detected; trying on-device generation anyway.";
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Check availability without creating a session (so `downloadable` is visible). */
export async function checkBrowserAiAvailability(
  api: BrowserAiModelApi | undefined = getBrowserAiModel(),
  timeoutMs = 5_000,
): Promise<BrowserAiStatus> {
  if (!api) {
    return { availability: "unavailable", message: statusMessage("unavailable") };
  }

  try {
    if (typeof api.availability === "function") {
      const raw = await withTimeout(
        Promise.resolve(api.availability()),
        timeoutMs,
        "Chrome built-in AI availability check timed out.",
      );
      const availability = normalizeAvailability(raw);
      return { availability, message: statusMessage(availability) };
    }

    if (typeof api.capabilities === "function") {
      const raw = await withTimeout(
        Promise.resolve(api.capabilities()),
        timeoutMs,
        "Chrome built-in AI capability check timed out.",
      );
      const capability = isRecord(raw) ? raw["available"] : undefined;
      const availability = normalizeAvailability(capability);
      return { availability, message: statusMessage(availability) };
    }
  } catch {
    return {
      availability: "unavailable",
      message: "Chrome built-in AI could not be checked, so the extension will use another engine.",
    };
  }

  return { availability: "unknown", message: statusMessage("unknown") };
}

async function runPromptText(
  api: BrowserAiModelApi,
  prompts: { system: string; user: string },
  timeoutMs: number,
): Promise<{ ok: true; text: string } | BrowserAiFailure> {
  const status = await checkBrowserAiAvailability(api);

  if (status.availability === "unavailable") {
    return { ok: false, code: "unavailable", reason: status.message };
  }
  if (status.availability === "downloadable" || status.availability === "downloading") {
    return { ok: false, code: status.availability, reason: status.message };
  }

  let session: BrowserAiSession;
  let userPrompt = prompts.user;

  try {
    try {
      session = await api.create({
        initialPrompts: [{ role: "system", content: prompts.system }],
      });
    } catch {
      // Some builds reject initialPrompts; fold the system brief into the prompt.
      session = await api.create();
      userPrompt = `${prompts.system}\n\n${prompts.user}`;
    }
  } catch (error) {
    return {
      ok: false,
      code: "error",
      reason: `Chrome built-in AI could not start a session: ${errorMessage(error)}`,
    };
  }

  try {
    const raw = await withTimeout(
      session.prompt(userPrompt),
      timeoutMs,
      `Chrome built-in AI did not answer within ${timeoutMs} ms.`,
    );
    return { ok: true, text: raw };
  } catch (error) {
    return {
      ok: false,
      code: "error",
      reason: `Chrome built-in AI failed: ${errorMessage(error)}`,
    };
  } finally {
    try {
      await session.destroy?.();
    } catch {
      // Session teardown is best-effort.
    }
  }
}

async function runJsonPrompt<T>(
  api: BrowserAiModelApi,
  prompts: { system: string; user: string },
  schema: z.ZodType<T>,
  timeoutMs: number,
): Promise<BrowserAiResult<T>> {
  const rawResult = await runPromptText(api, prompts, timeoutMs);
  if (!rawResult.ok) {
    return rawResult;
  }
  if (isGarbledOutput(rawResult.text)) {
    return { ok: false, code: "garbled", reason: GARBLED_OUTPUT_NOTICE };
  }

  const parsed = parseModelJson(rawResult.text, schema);
  if (!parsed.ok) {
    return {
      ok: false,
      code: parsed.error.kind,
      reason: `Chrome built-in AI returned unusable output: ${parsed.error.message}`,
    };
  }

  return { ok: true, data: parsed.data };
}

/** Run the transcreation prompt fully on-device with Chrome's built-in AI. */
export async function transcreateWithBrowserAi(
  api: BrowserAiModelApi | undefined,
  input: TranscreateInput,
  options: { timeoutMs?: number } = {},
): Promise<BrowserAiResult<TranscreateResponse>> {
  if (!api) {
    return {
      ok: false,
      code: "unavailable",
      reason: statusMessage("unavailable"),
    };
  }

  const parsed = transcreateInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid_shape",
      reason: "Transcreation input is incomplete or invalid.",
    };
  }

  return runJsonPrompt(
    api,
    buildTranscreatePrompts(parsed.data),
    transcreateResponseSchema,
    options.timeoutMs ?? DEFAULT_BROWSER_AI_TIMEOUT_MS,
  );
}

/**
 * Run the compact in-place rewrite on-device with Chrome's built-in AI.
 *
 * Small models get the short plain-text prompt and return exactly one
 * paragraph. Garbled output is rejected with a typed `garbled` failure instead
 * of being treated as a successful rewrite.
 */
export async function rewriteWithBrowserAi(
  api: BrowserAiModelApi | undefined,
  input: RewriteInput,
  options: { timeoutMs?: number } = {},
): Promise<BrowserAiResult<RewriteResponse>> {
  if (!api) {
    return {
      ok: false,
      code: "unavailable",
      reason: statusMessage("unavailable"),
    };
  }

  const parsed = rewriteInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid_shape",
      reason: "Rewrite input is incomplete or invalid.",
    };
  }

  const rawResult = await runPromptText(
    api,
    buildCompactRewritePrompt(parsed.data),
    options.timeoutMs ?? DEFAULT_BROWSER_AI_TIMEOUT_MS,
  );
  if (!rawResult.ok) {
    return rawResult;
  }

  const text = rawResult.text.trim();
  if (isGarbledOutput(text)) {
    return { ok: false, code: "garbled", reason: GARBLED_OUTPUT_NOTICE };
  }

  return { ok: true, data: { variants: [{ label: "Localized", text }] } };
}

/** Run the Vibe Check prompt fully on-device with Chrome's built-in AI. */
export async function vibeCheckWithBrowserAi(
  api: BrowserAiModelApi | undefined,
  input: VibeCheckInput,
  options: { timeoutMs?: number } = {},
): Promise<BrowserAiResult<VibeCheckResponse>> {
  if (!api) {
    return {
      ok: false,
      code: "unavailable",
      reason: statusMessage("unavailable"),
    };
  }

  const parsed = vibeCheckInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid_shape",
      reason: "Vibe check input is incomplete or invalid.",
    };
  }

  return runJsonPrompt(
    api,
    buildVibeCheckPrompts(parsed.data),
    vibeCheckResponseSchema,
    options.timeoutMs ?? DEFAULT_BROWSER_AI_TIMEOUT_MS,
  );
}
