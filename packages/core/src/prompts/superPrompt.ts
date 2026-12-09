import {
  buildTranscreatePrompts,
  transcreateInputSchema,
  type TranscreateInput,
} from "./transcreate.js";
import { buildVibeCheckPrompts, vibeCheckInputSchema, type VibeCheckInput } from "./vibeCheck.js";

export type SuperPromptKind = "transcreate" | "vibe";

/** A complete, paste-ready brief for a general-purpose web AI chat box. */
export interface SuperPrompt {
  kind: SuperPromptKind;
  /** The single message the user pastes into ChatGPT / Gemini / Claude / DeepSeek. */
  prompt: string;
  system: string;
  user: string;
}

function joinPrompt(system: string, user: string, intro: string): string {
  return [intro, "", system, "", user].join("\n");
}

/**
 * Build the zero-key transcreation super prompt.
 *
 * It wraps the same platform-driven prompt used by the direct API engines, so
 * community culture, the anti-AI blacklist, tone guidance, length limits, and
 * the strict JSON response contract all travel with the prompt. No API key or
 * configuration is read here.
 */
export function buildTranscreateSuperPrompt(input: TranscreateInput): SuperPrompt {
  const parsed = transcreateInputSchema.parse(input);
  const prompts = buildTranscreatePrompts(parsed);

  return {
    kind: "transcreate",
    prompt: joinPrompt(
      prompts.system,
      prompts.user,
      "This message is a complete cross-cultural transcreation brief. Follow every instruction in it exactly, then reply with only the requested JSON object.",
    ),
    system: prompts.system,
    user: prompts.user,
  };
}

/**
 * Build the zero-key Vibe Check super prompt: same decoder rules, same
 * platform context, same JSON contract, but assembled for a web AI chat.
 */
export function buildVibeCheckSuperPrompt(input: VibeCheckInput): SuperPrompt {
  const parsed = vibeCheckInputSchema.parse(input);
  const prompts = buildVibeCheckPrompts(parsed);

  return {
    kind: "vibe",
    prompt: joinPrompt(
      prompts.system,
      prompts.user,
      "This message is a complete cross-cultural vibe-check brief. Follow every instruction in it exactly, then reply with only the requested JSON object.",
    ),
    system: prompts.system,
    user: prompts.user,
  };
}

export interface WebAiTarget {
  id: WebAiTargetId;
  label: string;
  /** Base chat URL, without any prompt query parameter. */
  url: string;
  /** True when the provider accepts a pre-filled prompt in the URL. */
  supportsPromptQuery: boolean;
  /** Query parameter used by the provider, when supported. */
  queryParam?: string;
}

const WEB_AI_TARGET_DEFINITIONS = [
  {
    id: "chatgpt",
    label: "ChatGPT",
    url: "https://chatgpt.com/",
    supportsPromptQuery: true,
    queryParam: "q",
  },
  {
    id: "gemini",
    label: "Gemini",
    url: "https://gemini.google.com/app",
    supportsPromptQuery: false,
  },
  {
    id: "claude",
    label: "Claude",
    url: "https://claude.ai/new",
    supportsPromptQuery: false,
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    url: "https://chat.deepseek.com",
    supportsPromptQuery: false,
  },
] as const;

export type WebAiTargetId = (typeof WEB_AI_TARGET_DEFINITIONS)[number]["id"];

export const WEB_AI_TARGETS: readonly WebAiTarget[] = WEB_AI_TARGET_DEFINITIONS;

export const DEFAULT_WEB_AI_TARGET: WebAiTargetId = "chatgpt";

/**
 * Browsers and providers both impose URL limits. Above this many encoded
 * characters we still copy the full prompt to the clipboard but open the plain
 * chat URL instead of risking a truncated or rejected query.
 */
export const MAX_WEB_AI_QUERY_LENGTH = 6_000;

export function isWebAiTargetId(value: unknown): value is WebAiTargetId {
  return typeof value === "string" && WEB_AI_TARGETS.some((target) => target.id === value);
}

/** Resolve a stored target id, falling back to ChatGPT for unknown values. */
export function getWebAiTarget(id?: string | null): WebAiTarget {
  const match = WEB_AI_TARGETS.find((target) => target.id === id);
  return match ?? (WEB_AI_TARGETS[0] as WebAiTarget);
}

export interface WebAiUrl {
  target: WebAiTarget;
  url: string;
  /** Whether the prompt fit into the query string. When false, use the clipboard. */
  includedInQuery: boolean;
}

/**
 * Build the target URL and encode the prompt for providers that support it.
 * `encodeURIComponent` is load-bearing: prompts contain newlines, `&`, `#`,
 * quotes, and non-ASCII prose that would otherwise corrupt the query.
 */
export function buildWebAiUrl(prompt: string, targetId?: string | null): WebAiUrl {
  const target = getWebAiTarget(targetId);

  if (!target.supportsPromptQuery || !target.queryParam) {
    return { target, url: target.url, includedInQuery: false };
  }

  const encoded = encodeURIComponent(prompt);
  if (encoded.length > MAX_WEB_AI_QUERY_LENGTH) {
    return { target, url: target.url, includedInQuery: false };
  }

  const separator = target.url.includes("?") ? "&" : "?";
  return {
    target,
    url: `${target.url}${separator}${target.queryParam}=${encoded}`,
    includedInQuery: true,
  };
}
