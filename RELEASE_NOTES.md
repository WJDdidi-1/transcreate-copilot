# TransCreate Copilot v0.2.2 — five rule-engine fixes from live testing

Patch release for the deterministic engine. No tool was added or removed; `audit_social_post`,
`get_platform_playbook`, and `decode_thread_vibe` now behave the way the docs promised in real
threads.

## What changed

1. **Quoted examples are exempt from the cliché scan.** Before matching the AI/marketing blacklist,
   `audit_social_post` detects double-quoted text (`"…"` and `“…”`), inline code (`` `…` ``), and
   Markdown blockquote lines (first non-space character `>`). A cliché inside one of those spans is
   reported as `ai-cliche` with severity `info`, `quoted: true`, and 0 score deduction. Unquoted
   occurrences still count normally, and a mixed draft keeps its critical issues.
2. **Smoother, more discriminating scoring.** Critical costs 20 (was 30), warning 6 (was 8), info 0
   (was 2). A specificity adjustment (−14…+6) rewards numbers, technical nouns, and action verbs
   over vague filler; a sentence-variety adjustment (−6…+4) rewards varied sentence lengths and
   distinct openers. The total is clamped to 0–100. `pass = no critical && score >= 60`. A clean but
   generic draft lands at 80–92; a dense, specific, issue-free draft at 95–100.
3. **`decode_thread_vibe` no longer contradicts itself.** Sarcasm markers (`oh great`, `/s`,
   `sure, because…`), strong emotional punctuation (`!!`, `?!`), repeated caps, and rhetorical
   challenge patterns now produce real `vibeSignals`. When any marker fires, the fallback
   “No strong tone marker…” is never included; a genuinely neutral post still gets it.
4. **Technical objections are extracted.** `decode_thread_vibe` returns
   `objections: [{ id, quote, premise, replyHint }]` (empty when none) for prompt/API-wrapper
   accusations (`AI wrapper`, `ChatGPT wrapper`, `3-line system prompt`, `thin wrapper`,
   `just calls OpenAI`), invented-demand claims (`nobody actually has`, `nobody asked for`),
   `reinventing the wheel`, `why not just…`, no-moat claims, toy-project dismissals, and accuracy
   concerns. The first `replyAngles` entry now answers the first objection before the general angles.
5. **Show HN title rules are shared between audit and playbook.** When the first line starts with
   `Show HN:`, the whole line must be ≤ 80 characters (`hn-show-title-length`; warning at 81–120,
   critical above that) and must not use marketing adjectives (`hn-show-title-hype`, e.g.
   `revolutionary`, `game-changing`, `best`, `ultimate`, `amazing`, `world-class`). Both rule ids
   live in `packages/mcp-server/src/data/rules.ts`; `get_platform_playbook` returns them in
   `ruleConstraints` for Hacker News, so the playbook and the audit cannot drift.

## Before and after

Quoted example (was penalized as a real launch cliché):

```text
Our linter flags "thrilled to announce" in a draft. It cut my review time from 20 minutes to 5.
```

- v0.2.1: 70/100, fail — `ai-cliche` critical, no way to write about a cliché without failing.
- v0.2.2: 100/100, pass — `ai-cliche` info with `quoted: true`, 0 deduction.

Clean but generic copy (was rewarded with a perfect score for saying nothing):

```text
We help teams communicate better. Our platform makes work easier for everyone. It is simple to use
and fits the way you already work.
```

- v0.2.1: 100/100, pass — no issue, no signal that the draft is generic.
- v0.2.2: 89/100, pass — still admissible, now clearly weaker than a specific draft.

Dense, specific copy stays at the top: "I cut p95 latency from 480ms to 90ms on a 2,000-row
Postgres table…" scores 100/100 in both versions. An 81-character `Show HN:` title, previously
unchecked, now returns `hn-show-title-length` (warning) with the overage and a shorter rewrite; an
80-character title passes.

## Install

Way A — npx, once `@transcreate/mcp-server` is on npm:

```sh
claude mcp add transcreate -- npx -y @transcreate/mcp-server
```

```json
{
  "mcp": {
    "servers": {
      "transcreate": { "type": "local", "command": ["npx", "-y", "@transcreate/mcp-server"] }
    }
  }
}
```

Cursor uses the same idea with `"command": "npx"` and `"args": ["-y", "@transcreate/mcp-server"]`.

Way B — local source build:

```sh
git clone https://github.com/WJDdidi-1/transcreate-copilot
cd transcreate-copilot && pnpm install && pnpm -r build
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

## Verification

```sh
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

The suite grows to core 119, MCP server 65, quota router 30, growth agent 55. New tests cover all
three quoted-exemption types plus a mixed case, both score bands, `oh great`/`?!`/neutral vibe
consistency, the `3-line system prompt` objection, Show HN 80/81/hype behavior, and the shared
playbook rule ids. `packages/mcp-server/dist/bin.js` is rebuilt so the existing host registration
keeps working.

---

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
