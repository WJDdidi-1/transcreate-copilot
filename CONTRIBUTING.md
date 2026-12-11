# Contributing to TransCreate Copilot

Thanks for helping make cross-cultural writing less robotic. This repository is a pnpm workspace
with three active deliverables:

- `packages/core` — the deterministic cross-cultural rules engine (`@transcreate/core`).
- `packages/mcp-server` — the stdio MCP server (`transcreate-mcp-server`).
- `packages/skill` — the open-source Agent Skill for local coding agents.

The old Chrome extension lives in `archive/extension` for history only. It is not part of the
workspace, so it is not installed, typechecked, tested, or built.

## Setup

Requirements: Node.js 22.12+ and pnpm 11+ (the repo pins the pnpm version in `package.json`).

```bash
git clone https://github.com/WJDdidi-1/transcreate-copilot.git
cd transcreate-copilot
pnpm install
```

No API key is needed to develop or test. The MCP server calls no external model; tests use an
in-memory transport and temporary persona directories.

## Develop

```bash
pnpm -r typecheck        # strict TypeScript across core and mcp-server
pnpm -r test             # Vitest for core, MCP tools, and the MCP transport
pnpm -r build            # builds core, then mcp-server with the transcreate-mcp bin
pnpm --filter transcreate-mcp-server test
```

Smoke test the stdio server after a build:

```bash
node packages/mcp-server/dist/bin.js
```

### `@transcreate/core` constraints

`packages/core` must stay platform-neutral: no `fs`, `path`, `node:*`, or any other Node-only
import. It is a pure rule/prompt library and may be bundled into other hosts. Use native `fetch`,
`AbortController`, and standard Web APIs only. If you need a Node API in a test, inject a fake
instead of importing one.

### `transcreate-mcp-server` constraints

- Zero external LLM API calls. All logic is deterministic and local; the host agent supplies the
  model.
- Every tool has a validated input schema and a stable output contract. Do not add a tool without
  tests for happy paths, invalid input, and platform boundaries.
- Persisted data belongs under `~/.transcreate` (or `TRANSCREATE_HOME`), never in the repo. Writes
  must be atomic, mode `0600`, and must reject symlinks.
- Never write logs to stdout; stdout is the MCP protocol channel. Use stderr.

### `@transcreate/skill` constraints

- The Skill is Markdown. Keep `SKILL.md` frontmatter valid and keep the two-pass audit loop
  mandatory.
- Platform references must match the MCP audit rule ids. When you add a rule, update the matching
  `references/*-rules.md` table.
- Do not add a platform to the skill without adding it to `platformIdSchema`, the audit config, the
  playbook data, and the tests.

### Style

- TypeScript strict mode, no `any` in public APIs.
- New platform rules need a zod schema-validated entry and at least one resolver/audit test.
- Prompt changes should keep the strict JSON contract and the anti-AI blacklist.
- UI changes to the archived extension are out of scope.

## Tests

Run the full gate before opening a PR:

```bash
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

Add tests for behavior, not snapshots. Cover success, invalid/missing input, empty and
punctuation-only text, long text, every platform boundary, known bad copy failing, clean copy
passing, persona file safety, and a real in-memory MCP round trip.

## Security

Do not open a public issue for a vulnerability. Report it through the private advisory flow in
[SECURITY.md](./SECURITY.md) and never paste API keys, tokens, or private drafts into an issue.
Audited text and persona content are local data; they are never executed and never sent to a model
by this project.

## Pull requests

- Keep commits focused and describe the user-visible change.
- Do not commit secrets, `node_modules`, `dist`, `.output`, `.wxt`, coverage output, or generated
  ONNX assets.
- Update the English and Chinese READMEs together when behavior or setup changes.
- CI must be green; reviewers may ask for a platform rule or prompt to include a regression test.

## License

By contributing you agree that your contributions are licensed under the MIT License.
