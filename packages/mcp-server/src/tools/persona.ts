import { randomUUID } from "node:crypto";
import { chmod, lstat, mkdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve, sep, dirname } from "node:path";
import type { CreatorPersona, PersonaInput, PersonaPatch, PersonaResult } from "../types.js";
import { personaInputSchema, personaResultSchema, personaSchema } from "../types.js";

/** The one constraint a creator cannot remove. */
export const HARD_CONSTRAINT = "never fabricate facts";

const MAX_PERSONA_BYTES = 256 * 1024;

export class PersonaStoreError extends Error {
  override name = "PersonaStoreError";
}

export interface PersonaStoreOptions {
  /**
   * Directory that contains `persona.json`. Overrides TRANSCREATE_HOME and the default
   * `~/.transcreate`. Tests must pass a temporary directory here (or set TRANSCREATE_HOME)
   * so they never touch the real home directory.
   */
  baseDir?: string;
  /** Injectable home for unit tests that want to exercise the default path. */
  homeDir?: string;
  /** Injectable environment for tests that want to exercise TRANSCREATE_HOME. */
  env?: NodeJS.ProcessEnv;
}

export function resolvePersonaDir(options: PersonaStoreOptions = {}): string {
  if (options.baseDir) {
    return resolve(options.baseDir);
  }
  const env = options.env ?? process.env;
  const override = env.TRANSCREATE_HOME?.trim();
  if (override) {
    return resolve(override);
  }
  return join(options.homeDir ?? homedir(), ".transcreate");
}

export function personaFilePath(options: PersonaStoreOptions = {}): string {
  return join(resolvePersonaDir(options), "persona.json");
}

export function defaultPersona(): CreatorPersona {
  return personaSchema.parse({
    productBackground: "",
    techStack: [],
    audience: "",
    voice: {
      tone: "direct, plain, first person",
      sentenceLength: "short",
      humor: "dry, light, never at a reader's expense",
      do: ["disclose affiliation", "lead with a concrete problem or result"],
      avoid: ["marketing adjectives", "invented metrics or customers"],
    },
    hardConstraints: [HARD_CONSTRAINT],
    links: { website: "", github: "", x: "" },
  });
}

function normalizeConstraint(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The hard constraint is always present, even if the caller tries to remove it. */
export function withHardConstraint(persona: CreatorPersona): CreatorPersona {
  const hasConstraint = persona.hardConstraints.some(
    (entry) => normalizeConstraint(entry) === normalizeConstraint(HARD_CONSTRAINT),
  );
  const hardConstraints = hasConstraint
    ? persona.hardConstraints
    : [HARD_CONSTRAINT, ...persona.hardConstraints];
  return { ...persona, hardConstraints };
}

function mergePersona(current: CreatorPersona, patch: PersonaPatch): CreatorPersona {
  return withHardConstraint(
    personaSchema.parse({
      productBackground: patch.productBackground ?? current.productBackground,
      techStack: patch.techStack ?? current.techStack,
      audience: patch.audience ?? current.audience,
      voice: {
        ...current.voice,
        ...(patch.voice ?? {}),
        do: patch.voice?.do ?? current.voice.do,
        avoid: patch.voice?.avoid ?? current.voice.avoid,
      },
      hardConstraints: patch.hardConstraints
        ? [
            ...new Set([
              HARD_CONSTRAINT,
              ...current.hardConstraints,
              ...patch.hardConstraints,
            ]),
          ]
        : current.hardConstraints,
      links: { ...current.links, ...(patch.links ?? {}) },
    }),
  );
}

async function assertSafeExistingFile(path: string): Promise<boolean> {
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw new PersonaStoreError(`Could not inspect ${path}: ${(error as Error).message}`);
  }
  if (info.isSymbolicLink()) {
    throw new PersonaStoreError(
      `Refusing to read ${path} because it is a symbolic link. Remove the link and run the operation again.`,
    );
  }
  if (!info.isFile()) {
    throw new PersonaStoreError(`Refusing to read ${path} because it is not a regular file.`);
  }
  if (info.size > MAX_PERSONA_BYTES) {
    throw new PersonaStoreError(
      `Refusing to read ${path} because it is larger than ${MAX_PERSONA_BYTES} bytes.`,
    );
  }
  return true;
}

async function readPersona(path: string): Promise<{ persona: CreatorPersona; exists: boolean }> {
  const exists = await assertSafeExistingFile(path);
  if (!exists) {
    return { persona: defaultPersona(), exists: false };
  }
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    throw new PersonaStoreError(`Could not read ${path}: ${(error as Error).message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new PersonaStoreError(
      `persona.json is not valid JSON (${(error as Error).message}). Fix or remove ${path}; it was not overwritten.`,
    );
  }
  const result = personaSchema.safeParse(parsed);
  if (!result.success) {
    throw new PersonaStoreError(
      `persona.json does not match the persona schema: ${result.error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; ")}`,
    );
  }
  return { persona: withHardConstraint(result.data), exists: true };
}

async function ensureBaseDir(baseDir: string): Promise<void> {
  await mkdir(baseDir, { recursive: true, mode: 0o700 });
  try {
    const info = await lstat(baseDir);
    if (info.isSymbolicLink()) {
      throw new PersonaStoreError(
        `Refusing to use ${baseDir} because it is a symbolic link. Use a real directory.`,
      );
    }
    if (!info.isDirectory()) {
      throw new PersonaStoreError(`${baseDir} exists but is not a directory.`);
    }
    // Keep an existing directory usable even if the umask created it permissively.
    await chmod(baseDir, 0o700);
  } catch (error) {
    if (error instanceof PersonaStoreError) {
      throw error;
    }
    throw new PersonaStoreError(`Could not prepare ${baseDir}: ${(error as Error).message}`);
  }
}

async function atomicWrite(path: string, persona: CreatorPersona): Promise<void> {
  const baseDir = dirname(path);
  await ensureBaseDir(baseDir);
  const resolvedBase = resolve(baseDir);
  const resolvedPath = resolve(path);
  if (resolvedPath !== join(resolvedBase, "persona.json")) {
    throw new PersonaStoreError("Refusing to write outside the persona directory.");
  }

  const temporary = join(
    resolvedBase,
    `.persona.json.${process.pid}.${randomUUID().replace(/-/g, "")}.tmp`,
  );
  const body = `${JSON.stringify(persona, null, 2)}\n`;
  try {
    await writeFile(temporary, body, { mode: 0o600, flag: "wx" });
    await rename(temporary, resolvedPath);
    await chmod(resolvedPath, 0o600);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined);
    throw new PersonaStoreError(`Could not write ${path}: ${(error as Error).message}`);
  }
}

/**
 * Read, replace, or deep-merge the creator persona. Writes are atomic (temp file + rename) and
 * the file is created with 0600 permissions. Symbolic links and oversized files are rejected.
 */
export async function manageCreatorPersona(
  input: PersonaInput,
  options: PersonaStoreOptions = {},
): Promise<PersonaResult> {
  const parsed = personaInputSchema.parse(input);
  const path = personaFilePath(options);
  const { persona: current, exists } = await readPersona(path);

  if (parsed.operation === "get") {
    return personaResultSchema.parse({
      operation: "get",
      path,
      created: false,
      persona: current,
    });
  }

  let next: CreatorPersona;
  if (parsed.operation === "set") {
    next = withHardConstraint(personaSchema.parse(parsed.persona));
  } else {
    next = mergePersona(current, parsed.patch);
  }

  await atomicWrite(path, next);
  return personaResultSchema.parse({
    operation: parsed.operation,
    path,
    created: !exists,
    persona: next,
  });
}

/** Remove the persona file. Intended for explicit user resets, not for normal tool calls. */
export async function resetCreatorPersona(options: PersonaStoreOptions = {}): Promise<void> {
  const path = personaFilePath(options);
  await unlink(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") {
      throw error;
    }
  });
}

export function personaPathIsInside(baseDir: string, candidate: string): boolean {
  const base = resolve(baseDir);
  const path = resolve(candidate);
  return path === base || path.startsWith(`${base}${sep}`);
}
