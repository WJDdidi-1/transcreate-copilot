# TransCreate Copilot v0.2.1 — zero-config npx and clearer architecture

Patch release focused on packaging and documentation. The rules and the four tools are unchanged; the
MCP server is now shaped like a real npm package and can run with one npx command once published.

## What changed

- **Zero-config npx.** `@transcreate/mcp-server` is publishable: `bin` points at `dist/bin.js`
  (executable, `#!/usr/bin/env node`), `files` ships only `dist` + `README.md`, `prepublishOnly`
  rebuilds, and `publishConfig.access` is public. The build bundles `@transcreate/core` into the
  server, so users install one package instead of a workspace.
- **Version from package metadata.** `serverInfo.version` now reads `package.json` instead of a
  hardcoded string, so an MCP `initialize` never reports a stale version.
- **Package metadata.** Added `description`, `keywords`, `repository`, `homepage`, `bugs`, and
  `engines.node >=22.12.0`; removed `private`; fixed `types` to the emitted `dist/index.d.ts`.
- **Architecture framing in both READMEs.** The two core products are now first:
  `packages/mcp-server` (deterministic QA, playbooks, vibe decode, persona) and
  `packages/skill/transcreate-social` (two-pass writing workflow). `packages/quota-router` and
  `packages/growth-agent` are marked optional internal automation; the Chrome extension is marked
  archived/historical only.
- **Setup docs.** English and Chinese READMEs, `examples/mcp/*.json`, and a new package README show
  Way A (npx one-liner) and Way B (local source build) without duplicated or contradictory steps.
- **Version bump.** Root, core, mcp-server, skill, quota-router, and growth-agent are all `0.2.1`.

## Install and configure

Way A — npx (recommended; requires the npm release):

```sh
claude mcp add transcreate -- npx -y @transcreate/mcp-server
```

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "npx",
      "args": ["-y", "@transcreate/mcp-server"]
    }
  }
}
```

Way B — local source build:

```sh
pnpm install
pnpm --filter @transcreate/mcp-server build
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

The npx path needs `@transcreate/mcp-server@0.2.1` on npm; before that release, use the local build.
For OpenCode use `"command": ["npx", "-y", "@transcreate/mcp-server"]` with `"type": "local"`. Full
examples are in `examples/mcp/`.

## Upgrade note

Nothing changes in the tool schemas, audit rules, or persona format, so existing configs keep
working. If you run from source, pull, run `pnpm install`, then rebuild the server. If you pinned a
local `dist/bin.js` path, the path is unchanged. Replace a hardcoded `node .../dist/bin.js` command
with the npx command only after the npm package is published.

## Verification

```sh
pnpm -r typecheck && pnpm -r test && pnpm -r build
cd packages/mcp-server && npm pack --dry-run
```

The suite remains green (core 119, MCP server 45, quota router 30, growth agent 55). The packed
tarball was installed outside the repository and completed an MCP `initialize` + `tools/list`
handshake with all four tools.

---

# TransCreate Copilot v0.2.0 — strategic refocus

This release narrows the project to the part that was always the product: the deterministic
cross-cultural rules, an Agent Skill that applies them, and a local MCP server that makes the rules
callable by any host agent. The Chrome extension is archived.

## What changed

- **New `@transcreate/mcp-server`.** A stdio MCP server built on the official
  `@modelcontextprotocol/sdk`, with four tools:
  `audit_social_post`, `get_platform_playbook`, `decode_thread_vibe`, and
  `manage_creator_persona`. Zero external LLM API calls; all logic is local and deterministic.
- **Expanded `@transcreate/core`.** Hacker News and Dev.to are now first-class platform rules
  alongside Reddit, X, and Product Hunt. The shared anti-AI blacklist is still the floor that every
  platform extends.
- **Skill v2.** `SKILL.md` now enforces a mandatory generate → `audit_social_post` → fix → re-audit
  loop, with new `references/hackernews-rules.md` and `references/devto-rules.md`, and audit-rule
  mappings in the Reddit, X, and Product Hunt references.
- **New README (English + Chinese).** Opens with a real Chinese draft → ordinary translation that
  steps on landmines → native Reddit and Show HN versions, then gives copy-paste setup for Claude
  Code, OpenCode, and Cursor.
- **Installer.** `scripts/install-skill.sh` symlinks the skill into `~/.claude/skills` and
  `~/.config/opencode/skills`, is idempotent, and backs up real directories instead of deleting
  them.
- **Archived extension.** `apps/extension` moved to `archive/extension` with history preserved.
  It is removed from the pnpm workspace, so `@huggingface/transformers`, `onnxruntime-web`, WXT,
  React, and Tailwind are no longer installed. `pnpm -r typecheck/test/build` no longer touch it.

## Install

```sh
pnpm install
pnpm -r typecheck && pnpm -r test && pnpm -r build
./scripts/install-skill.sh
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

## Known limits

- The rule engine is opinionated and English-centric. A native speaker can still find phrasing the
  linter misses.
- `decode_thread_vibe` detects known slang and sarcasm markers; it does not understand arbitrary
  context. The returned scaffold tells the host what to fill in.
- The MCP server is not yet published to npm; run it from the built `dist/bin.js` in this
  repository.
- The archived extension is unsupported. Reviving it requires re-adding it to the workspace and
  installing its old dependencies.

## Verify

```sh
pnpm -r typecheck && pnpm -r test && pnpm -r build
pnpm --filter @transcreate/mcp-server test
```

See `README.md` for tool contracts and the launch checklist. The previous v0.1.0 extension release
is retained in `archive/extension` and `docs/store/` as historical material.
