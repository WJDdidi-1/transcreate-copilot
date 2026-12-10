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
