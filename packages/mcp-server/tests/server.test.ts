import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTranscreateServer } from "../src/server.js";
import type { AuditResult, PersonaResult, Playbook, VibeResult } from "../src/types.js";

let baseDir: string;

interface ToolCallResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

async function connect(): Promise<{
  client: Client;
  close: () => Promise<void>;
}> {
  const server = createTranscreateServer({ persona: { baseDir } });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "transcreate-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

function json<T>(result: ToolCallResult): T {
  const text = result.content.find((entry) => entry.type === "text")?.text;
  if (!text) {
    throw new Error("Tool returned no text content");
  }
  return JSON.parse(text) as T;
}

beforeEach(async () => {
  baseDir = await mkdtemp(join(tmpdir(), "transcreate-mcp-server-"));
});

afterEach(async () => {
  await rm(baseDir, { recursive: true, force: true });
});

describe("MCP server", () => {
  it("lists exactly the four documented tools with descriptions and annotations", async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name).sort()).toEqual([
        "audit_social_post",
        "decode_thread_vibe",
        "get_platform_playbook",
        "manage_creator_persona",
      ]);
      for (const tool of tools) {
        expect(tool.description?.length ?? 0).toBeGreaterThan(80);
        expect(tool.inputSchema.type).toBe("object");
      }
      const audit = tools.find((tool) => tool.name === "audit_social_post");
      expect(audit?.annotations?.readOnlyHint).toBe(true);
    } finally {
      await close();
    }
  });

  it("advertises the real manage_creator_persona input schema", async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      const persona = tools.find((tool) => tool.name === "manage_creator_persona");
      expect(persona).toBeDefined();
      const schema = persona?.inputSchema as {
        type?: string;
        properties?: Record<string, { enum?: string[] }>;
        required?: string[];
      };
      expect(schema.type).toBe("object");
      expect(Object.keys(schema.properties ?? {}).sort()).toEqual([
        "operation",
        "patch",
        "persona",
      ]);
      expect(schema.properties?.operation?.enum).toEqual(["get", "set", "merge"]);
      expect(schema.required ?? []).toContain("operation");
    } finally {
      await close();
    }
  });

  it("calls audit_social_post and returns structured content", async () => {
    const { client, close } = await connect();
    try {
      const result = (await client.callTool({
        name: "audit_social_post",
        arguments: {
          text: "Thrilled to announce our game-changer. Sign up now, limited time offer!",
          platform: "x",
        },
      })) as ToolCallResult;
      expect(result.isError).toBeFalsy();
      const payload = json<AuditResult>(result);
      expect(payload.pass).toBe(false);
      expect(payload.score).toBeLessThan(100);
      expect(payload.issues.length).toBeGreaterThan(0);
      expect(result.structuredContent?.score).toBe(payload.score);
    } finally {
      await close();
    }
  });

  it("rejects invalid tool input through schema validation", async () => {
    const { client, close } = await connect();
    try {
      const result = (await client.callTool({
        name: "audit_social_post",
        arguments: { text: "hello", platform: "myspace" },
      })) as ToolCallResult;
      expect(result.isError).toBe(true);
    } finally {
      await close();
    }
  });

  it("calls get_platform_playbook with five hooks", async () => {
    const { client, close } = await connect();
    try {
      const result = (await client.callTool({
        name: "get_platform_playbook",
        arguments: { platform: "hackernews", postType: "launch" },
      })) as ToolCallResult;
      const payload = json<Playbook>(result);
      expect(payload.hooks).toHaveLength(5);
      expect(payload.narrativeStructure.join(" ")).toContain("Show HN");
    } finally {
      await close();
    }
  });

  it("calls decode_thread_vibe with a complete scaffold", async () => {
    const { client, close } = await connect();
    try {
      const result = (await client.callTool({
        name: "decode_thread_vibe",
        arguments: {
          foreignText: "OP is right. ELI5? IMO this is a mid take. /s",
          platform: "reddit",
        },
      })) as ToolCallResult;
      const payload = json<VibeResult>(result);
      expect(payload.framework).toHaveLength(6);
      expect(payload.replyAngles).toHaveLength(3);
      expect(payload.slang.map((entry) => entry.term)).toContain("ELI5");
    } finally {
      await close();
    }
  });

  it("supports the persona get/set/merge lifecycle inside the sandbox", async () => {
    const { client, close } = await connect();
    try {
      const empty = (await client.callTool({
        name: "manage_creator_persona",
        arguments: { operation: "get" },
      })) as ToolCallResult;
      expect(json<PersonaResult>(empty).created).toBe(false);

      const set = (await client.callTool({
        name: "manage_creator_persona",
        arguments: {
          operation: "set",
          persona: {
            productBackground: "A deterministic copy checker.",
            techStack: ["TypeScript"],
            audience: "indie developers",
            voice: {
              tone: "plain",
              sentenceLength: "short",
              humor: "dry",
              do: ["disclose affiliation"],
              avoid: ["marketing adjectives"],
            },
            hardConstraints: ["never fabricate facts"],
            links: { website: "", github: "", x: "" },
          },
        },
      })) as ToolCallResult;
      const setPayload = json<PersonaResult>(set);
      expect(setPayload.created).toBe(true);
      expect(setPayload.path).toContain(baseDir);

      const merge = (await client.callTool({
        name: "manage_creator_persona",
        arguments: {
          operation: "merge",
          patch: { audience: "indie hackers", voice: { tone: "warm" } },
        },
      })) as ToolCallResult;
      const merged = json<PersonaResult>(merge);
      expect(merged.persona.audience).toBe("indie hackers");
      expect(merged.persona.voice.tone).toBe("warm");
      expect(merged.persona.productBackground).toContain("deterministic");
    } finally {
      await close();
    }
  });
});
