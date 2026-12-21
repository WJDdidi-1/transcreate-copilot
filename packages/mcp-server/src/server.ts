import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { auditSocialPost } from "./tools/audit.js";
import { getPlatformPlaybook } from "./tools/playbook.js";
import { decodeThreadVibe } from "./tools/vibe.js";
import { manageCreatorPersona, type PersonaStoreOptions } from "./tools/persona.js";
import {
  personaToolInputSchema,
  platformIdSchema,
  postTypeSchema,
  type PersonaInput,
} from "./types.js";

export interface ServerOptions {
  persona?: PersonaStoreOptions;
}

/**
 * Read the published version from package.json so serverInfo never drifts from the package.
 * The file sits one level above dist/index.js (or above src/server.ts in tests).
 */
function readPackageVersion(): string {
  try {
    const raw = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === "string" ? parsed.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function jsonResult(value: unknown): {
  content: { type: "text"; text: string }[];
  structuredContent: Record<string, unknown>;
} {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    structuredContent: value as Record<string, unknown>,
  };
}

const AUDIT_DESCRIPTION = [
  "Audit a social post draft against deterministic cross-cultural and platform rules before publishing.",
  "It checks AI/marketing clichés (with replacement suggestions), Chinese-English translationese, and platform hard-sell red lines for Reddit, X, Hacker News, Product Hunt, and Dev.to.",
  "Clichés and translationese patterns inside double quotes, inline code, or Markdown blockquotes are treated as quoted examples and reported as info, not critical.",
  "Returns a 0-100 score, pass/fail, the rulebook version, and every issue with a rule id, severity, excerpt, character index, fix, and attribution (kind: platform-requirement or house-style, source URL, date checked, rule version).",
  "Scoring: critical -20, warning -6, info 0, plus small specificity and sentence-variety adjustments, clamped to 0-100. Pass requires zero critical issues and a score of at least 60. This tool never calls a model; the host agent does the rewriting.",
].join(" ");

const PLAYBOOK_DESCRIPTION = [
  "Get the native narrative structure, formatting rhythm, community taboos, and exactly five high-engagement hooks for one platform and post type.",
  "Use it before drafting: launch, build_in_public, ask_feedback, or reply. Platform-specific community rules override these defaults.",
  "Matching audit rules in ruleConstraints carry the same attribution as audit_social_post: platform-requirement or house-style, source URL, date checked, and rule version.",
  "The hooks are structural examples, not facts to paste; never invent a number, customer, or anecdote to make one land.",
].join(" ");

const VIBE_DESCRIPTION = [
  "Decode a foreign-language community post without calling a model: mood, subtext, slang and abbreviations with meanings, sarcasm markers, technical objections, cultural cues, cautions, and three reply-angle scaffolds.",
  "Use it when a reply looks friendly but might be sarcastic, or when an abbreviation carries a status judgment.",
  "The built-in dictionary covers Hacker News, Reddit, X, Product Hunt, Dev.to, and common Chinese forum terms. Technical objections come back as { id, quote, premise, replyHint }, and the first reply angle answers the first objection. The scaffold tells the host what to fill in from the thread.",
].join(" ");

const PERSONA_DESCRIPTION = [
  "Read, replace, or merge the creator persona stored at ~/.transcreate/persona.json (override the directory with TRANSCREATE_HOME).",
  "The persona carries product background, tech stack, audience, voice/style, links, and the hard constraint “never fabricate facts”, which cannot be removed.",
  "Writes are atomic and the file is created with 0600 permissions; symbolic links and malformed JSON are rejected instead of overwritten.",
].join(" ");

/**
 * Build the stdio MCP server. It exposes four deterministic tools and performs no network I/O.
 */
export function createTranscreateServer(options: ServerOptions = {}): McpServer {
  const server = new McpServer(
    { name: "transcreate-mcp", version: readPackageVersion() },
    {
      instructions:
        "TransCreate is a deterministic cross-cultural writing tool. The host agent supplies the model. " +
        "For every social draft, call audit_social_post, fix every critical issue, then call it again until pass is true. " +
        "Use get_platform_playbook before drafting and decode_thread_vibe before replying to a foreign thread.",
    },
  );

  server.registerTool(
    "audit_social_post",
    {
      title: "Audit a social post",
      description: AUDIT_DESCRIPTION,
      inputSchema: {
        text: z
          .string()
          .min(1, "text must not be empty")
          .max(120_000, "text is too long (120,000 characters maximum)")
          .describe("The complete draft to audit, including title and body."),
        platform: platformIdSchema.describe(
          "Target community: reddit, x, hackernews, producthunt, or devto.",
        ),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ text, platform }) => jsonResult(auditSocialPost({ text, platform })),
  );

  server.registerTool(
    "get_platform_playbook",
    {
      title: "Get a platform playbook",
      description: PLAYBOOK_DESCRIPTION,
      inputSchema: {
        platform: platformIdSchema.describe(
          "Target community: reddit, x, hackernews, producthunt, or devto.",
        ),
        postType: postTypeSchema.describe(
          "Communicative act: launch, build_in_public, ask_feedback, or reply.",
        ),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ platform, postType }) => jsonResult(getPlatformPlaybook({ platform, postType })),
  );

  server.registerTool(
    "decode_thread_vibe",
    {
      title: "Decode a thread's vibe",
      description: VIBE_DESCRIPTION,
      inputSchema: {
        foreignText: z
          .string()
          .min(1, "foreignText must not be empty")
          .max(120_000, "foreignText is too long (120,000 characters maximum)")
          .describe("The post or comment to decode, verbatim."),
        platform: platformIdSchema.describe(
          "Where the thread lives: reddit, x, hackernews, producthunt, or devto.",
        ),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ foreignText, platform }) => jsonResult(decodeThreadVibe({ foreignText, platform })),
  );

  server.registerTool(
    "manage_creator_persona",
    {
      title: "Manage the creator persona",
      description: PERSONA_DESCRIPTION,
      inputSchema: personaToolInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      jsonResult(await manageCreatorPersona(input as unknown as PersonaInput, options.persona ?? {})),
  );

  return server;
}
