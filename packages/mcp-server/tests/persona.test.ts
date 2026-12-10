import { chmod, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HARD_CONSTRAINT,
  PersonaStoreError,
  defaultPersona,
  manageCreatorPersona,
  personaFilePath,
  resolvePersonaDir,
} from "../src/tools/persona.js";

let baseDir: string;

beforeEach(async () => {
  baseDir = await mkdtemp(join(tmpdir(), "transcreate-persona-"));
});

afterEach(async () => {
  await rm(baseDir, { recursive: true, force: true });
});

describe("manage_creator_persona", () => {
  it("returns the default persona without creating a file", async () => {
    const result = await manageCreatorPersona({ operation: "get" }, { baseDir });
    expect(result.operation).toBe("get");
    expect(result.created).toBe(false);
    expect(result.persona.hardConstraints).toContain(HARD_CONSTRAINT);
    expect(await readdir(baseDir)).toEqual([]);
  });

  it("sets a persona with 0600 permissions and reads it back", async () => {
    const result = await manageCreatorPersona(
      {
        operation: "set",
        persona: {
          productBackground: "I build deterministic developer tools.",
          techStack: ["TypeScript", "Node 22"],
          audience: "indie developers",
          voice: {
            tone: "plain and direct",
            sentenceLength: "short",
            humor: "dry",
            do: ["disclose affiliation"],
            avoid: ["marketing adjectives"],
          },
          hardConstraints: [HARD_CONSTRAINT, "never invent customers"],
          links: { website: "https://example.com", github: "", x: "" },
        },
      },
      { baseDir },
    );
    expect(result.created).toBe(true);
    expect(result.persona.productBackground).toContain("deterministic");

    const path = personaFilePath({ baseDir });
    const info = await stat(path);
    if (process.platform !== "win32") {
      expect(info.mode & 0o777).toBe(0o600);
    }
    const raw = JSON.parse(await readFile(path, "utf8")) as { techStack: string[] };
    expect(raw.techStack).toEqual(["TypeScript", "Node 22"]);

    const read = await manageCreatorPersona({ operation: "get" }, { baseDir });
    expect(read.persona.audience).toBe("indie developers");
  });

  it("deep merges voice and links while preserving unmentioned fields", async () => {
    await manageCreatorPersona(
      {
        operation: "set",
        persona: {
          productBackground: "Original background",
          techStack: ["TypeScript"],
          audience: "developers",
          voice: {
            tone: "direct",
            sentenceLength: "short",
            humor: "dry",
            do: ["disclose affiliation"],
            avoid: ["marketing adjectives"],
          },
          hardConstraints: [HARD_CONSTRAINT],
          links: { website: "https://example.com", github: "https://github.com/example", x: "" },
        },
      },
      { baseDir },
    );

    const merged = await manageCreatorPersona(
      {
        operation: "merge",
        patch: {
          techStack: ["TypeScript", "Vitest"],
          voice: { tone: "warm but plain", do: ["name the limitation"] },
          links: { x: "https://x.com/example" },
        },
      },
      { baseDir },
    );

    expect(merged.operation).toBe("merge");
    expect(merged.created).toBe(false);
    expect(merged.persona.productBackground).toBe("Original background");
    expect(merged.persona.techStack).toEqual(["TypeScript", "Vitest"]);
    expect(merged.persona.voice.tone).toBe("warm but plain");
    expect(merged.persona.voice.humor).toBe("dry");
    expect(merged.persona.voice.do).toEqual(["name the limitation"]);
    expect(merged.persona.voice.avoid).toEqual(["marketing adjectives"]);
    expect(merged.persona.links.github).toBe("https://github.com/example");
    expect(merged.persona.links.x).toBe("https://x.com/example");
  });

  it("cannot remove the hard constraint", async () => {
    const result = await manageCreatorPersona(
      {
        operation: "set",
        persona: {
          productBackground: "",
          techStack: [],
          audience: "",
          voice: {
            tone: "direct",
            sentenceLength: "short",
            humor: "dry",
            do: [],
            avoid: [],
          },
          hardConstraints: [],
          links: { website: "", github: "", x: "" },
        },
      },
      { baseDir },
    );
    expect(result.persona.hardConstraints).toContain(HARD_CONSTRAINT);

    const merged = await manageCreatorPersona(
      { operation: "merge", patch: { hardConstraints: [] } },
      { baseDir },
    );
    expect(merged.persona.hardConstraints).toContain(HARD_CONSTRAINT);
  });

  it("rejects malformed JSON without overwriting it", async () => {
    const path = personaFilePath({ baseDir });
    await writeFile(path, "{ not json", "utf8");
    await expect(manageCreatorPersona({ operation: "get" }, { baseDir })).rejects.toBeInstanceOf(
      PersonaStoreError,
    );
    expect(await readFile(path, "utf8")).toBe("{ not json");
  });

  it("rejects schema-invalid persona files", async () => {
    const path = personaFilePath({ baseDir });
    await writeFile(path, JSON.stringify({ techStack: "not-an-array" }), "utf8");
    await expect(manageCreatorPersona({ operation: "get" }, { baseDir })).rejects.toBeInstanceOf(
      PersonaStoreError,
    );
  });

  it("rejects a symbolic link instead of following it", async () => {
    const outside = await mkdtemp(join(tmpdir(), "transcreate-outside-"));
    const outsideFile = join(outside, "persona.json");
    await writeFile(outsideFile, JSON.stringify(defaultPersona()), "utf8");
    await symlink(outsideFile, personaFilePath({ baseDir }));
    await expect(manageCreatorPersona({ operation: "get" }, { baseDir })).rejects.toBeInstanceOf(
      PersonaStoreError,
    );
    await rm(outside, { recursive: true, force: true });
  });

  it("rejects a directory where the persona file should be", async () => {
    await mkdir(personaFilePath({ baseDir }));
    await expect(manageCreatorPersona({ operation: "get" }, { baseDir })).rejects.toBeInstanceOf(
      PersonaStoreError,
    );
  });

  it("uses TRANSCREATE_HOME as an override and leaves no temp files", async () => {
    const result = await manageCreatorPersona(
      { operation: "merge", patch: { audience: "test audience" } },
      { env: { TRANSCREATE_HOME: baseDir } },
    );
    expect(result.path).toBe(join(baseDir, "persona.json"));
    expect(result.persona.audience).toBe("test audience");
    expect(await readdir(baseDir)).toEqual(["persona.json"]);
  });

  it("resolves the default directory from an injected home", () => {
    expect(resolvePersonaDir({ env: {}, homeDir: "/tmp/fake-home" })).toBe(
      "/tmp/fake-home/.transcreate",
    );
    expect(resolvePersonaDir({ env: { TRANSCREATE_HOME: baseDir } })).toBe(baseDir);
  });

  it("validates invalid input shapes before touching the file", async () => {
    await expect(
      manageCreatorPersona({ operation: "merge", patch: { techStack: "nope" } } as never, {
        baseDir,
      }),
    ).rejects.toThrow();
    await expect(
      manageCreatorPersona({ operation: "destroy" } as never, { baseDir }),
    ).rejects.toThrow();
    expect(await readdir(baseDir)).toEqual([]);
  });

  it("keeps concurrent writes atomic and leaves one valid file", async () => {
    await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        manageCreatorPersona(
          { operation: "merge", patch: { audience: `audience-${index}` } },
          { baseDir },
        ),
      ),
    );
    const raw = JSON.parse(await readFile(personaFilePath({ baseDir }), "utf8")) as {
      audience: string;
      hardConstraints: string[];
    };
    expect(raw.audience).toMatch(/^audience-\d$/);
    expect(raw.hardConstraints).toContain(HARD_CONSTRAINT);
    const files = await readdir(baseDir);
    expect(files).toEqual(["persona.json"]);
  });
});
