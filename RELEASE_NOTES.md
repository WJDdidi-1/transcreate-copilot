# TransCreate Copilot v0.2.5 (2026-12-28) — weekly review docs, launch checklist, release post

Documentation-only patch release rolling up the 2026-12-28 weekly review. No tool, rule, or runtime
behavior changed; the `ruleVersion` and `rulebook.version` strings track the package version and now
read `0.2.5`.

## What changed

1. **Launch checklist reconciled with npm and GitHub.** `README.md` and `README_ZH.md` now tick the
   published `transcreate-mcp-server@0.2.4` release, tag `v0.2.4`, and GitHub release line alongside
   the earlier releases.
2. **Bluesky release post recorded.** `campaigns/v0.2-launch/bluesky-v024-post.md` adds the two
   v0.2.4 post variants (npm link and GitHub release link); the handoff deliverable from 2026-12-23
   is now committed instead of living only in an untracked handoff output.
3. **Weekly self-review entry.** `docs/learning-log.md` records the 2026-12-28 run: install parity
   with a frozen lockfile, CI green, 332 tests, all 19 campaign files scoring 90+ against the local
   MCP server, demo freshness verified from the GIF frames, and no new external feedback or rule
   changes. Lesson recorded: a release should tick its own checklist line in the same release
   commit.

## Verification

`pnpm -r typecheck && pnpm -r test && pnpm -r build` pass. The suite is core 123, MCP server 82,
quota router 46, growth agent 81 (332 total), matching `node scripts/docs-truth.mjs`. No code or
rule changed; only version strings, the rulebook version, docs, and release notes moved from
`0.2.4` to `0.2.5`.

# TransCreate Copilot v0.2.4 (2026-12-21) — Bluesky and Dev.to connectors, Gemini 4 Hydrogen drafting route, per-rule attribution

Internal automation release plus source attribution on the published MCP tools.

## What changed

0. **Per-rule attribution on `audit_social_post` and `get_platform_playbook`.** Every audit issue
   now carries an `attribution` object: `kind` (`platform-requirement` or `house-style`),
   `sourceTitle`, `sourceUrl`, `checkedAt`, and `ruleVersion`; the result adds `rulebook`
   (`version`, `reviewedAt`, `docUrl`). Platform requirements cite the published platform page
   (HN guidelines, Show HN guidelines, Reddit Rules/Content Policy, The X Rules, Product Hunt
   Community Guidelines, DEV Terms of Use); house-style rules cite the matching section of
   `docs/rulebook.md`. Shared `ruleConstraints` in playbooks carry the same attribution, and
   `packages/mcp-server/src/data/rule-attribution.ts` is the single registry (a test fails if an
   emitted rule id has no entry or the rulebook version drifts from `package.json`). This came
   from a Bluesky feature request: "Adding the source URL and date/version per rule would close
   the attribution gap and help distinguish a platform requirement from a house style rule."

1. **Drafting has its own route, now on Gemini 4 Hydrogen.** `@transcreate/quota-router` exposes the
   `post_drafting` intent (`routePostDrafting()`), which returns `antigravity/gemini-4-hydrogen` —
   the Antigravity Chat tab model `gemini-4-hydrogen`. `.orca/routing.json` adds the
   `antigravity-gemini` platform/policy with h5/weekly/d30 windows, a 70% guard, and the intent.
   The fallback chain is `opencode-go/gemini-4-argon` (the only Gemini inside OpenCode) →
   `local-static-fallback`. `pnpm quota:check` and the `quota-router draft` command print it.
   Correction: the earlier note that "Gemini Hydrogen does not exist" was wrong — it was inferred
   from `tools.opencode.models`, which lists only the OpenCode provider, not Orca's tabs.
2. **The execution chain is enforced in docs and config.** Draft on Gemini 4 Hydrogen
   (`antigravity/gemini-4-hydrogen`) with the `transcreate-social` Skill, `get_platform_playbook`,
   and `manage_creator_persona`; pass `audit_social_post` at **score >= 85 and `pass: true`**; only
   then let `growth-agent` publish or reply.
3. **Dev.to connector completed.** `fetchDevtoComments` reads `GET /api/comments?a_id=<articleId>`
   and flattens threaded replies with parent ids. `postDevtoComment` posts the Forem
   `comment.commentable_id` + `commentable_type: "Article"` envelope, supports `parent_id` replies,
   validates the article id, body, and parent, and keeps the typed `ConnectorResult` + `DRY_RUN`
   behavior.
4. **Bluesky connector added.** Official AT Protocol flow with fetch only:
   `com.atproto.server.createSession` (cached per instance, one refresh on 401),
   `com.atproto.repo.createRecord` for `app.bsky.feed.post` including threads with
   `reply: { root, parent }`, `app.bsky.notification.listNotifications` for `mention`/`reply`, and
   `app.bsky.notification.updateSeen`. Dry run is the default, text is capped at 300 code points,
   and no secret is logged. Bluesky feedback flows through the same classifier, regression fixture,
   `[Auto-Feedback]` GitHub issue, and `.orca/inbox/` task as other platforms.
5. **`pnpm growth:status`.** Builds the package, then reports every platform as configured/missing
   and probes Dev.to (`GET /api/users/me`) and Bluesky (`createSession`). `--json` is supported,
   secret values are never printed, and a missing key is a normal line rather than a failure.
6. **`smithery.yaml`.** Standard stdio start command for `npx -y transcreate-mcp-server`, so
   Smithery needs no build. Documented in both READMEs.
7. **`.env.example`** documents the Dev.to key link and the Bluesky handle + app password, noting
   that an app password is not the account password.
8. **Cross-tab handoff bus.** `.orca/handoff/` adds local-file queues (`to-antigravity`,
   `to-opencode`, `to-zcode`, `archive`) so the Orca agent tabs hand work to each other without a
   daemon or network hop. The protocol is `.orca/handoff/README.md`: fixed frontmatter, atomic claims
   by same-directory `rename(2)`, deliverables at `output_path`, and a verify-then-archive step in
   OpenCode. `pnpm handoff:status` prints per-queue counts, the oldest pending age, and malformed
   tasks, and lists headless CLI availability without running them. Rules are written into
   `.orca/WORKFLOW.md` §9, `AGENTS.md`, and `CLAUDE.md`.
5. **Docs truth is now a check, not a habit.** The weekly review found `README.md` and `README_ZH.md`
   claiming 305 tests when the suite had 315. `scripts/docs-truth.mjs` re-counts every vitest package
   with the JSON reporter and fails CI when the four per-package counts or the total drift. The launch
   checklist also gained a Node 24 CI job (a separate job, not a matrix entry, so the required
   `Typecheck, test, build` check name stays stable) and a tick for every step that was already done.
6. **The de-AI scan stopped punishing quoted examples, and CI now runs it.** `scripts/deai-scan.mjs`
   flagged `campaigns/v0.2-launch/devto-article.md` for phrases the article quotes *as bad examples*
   (“thrilled to announce”, “in today's fast-paced world”). The illustrative-span judgement that
   `audit_social_post` already applied moved into `@transcreate/core`
   (`findIllustrativeRanges`, `isInIllustrativeRange`); the audit imports it instead of keeping a
   private copy, and the scan passes `{ ignoreIllustrative: true }`. The scan was red on `main`
   because CI never ran it; it is now a required step, so the documented gate and CI agree.
9. **Quoted translationese examples are informational, not warnings.** An article that describes
   patterns such as “not only … but also”, `firstly`, or “in today's fast-paced world” used to lose
   points as if it had written them itself. `audit_social_post` now applies the same illustrative
   span check to `translationese.*` rules: quoted, inline-code, and blockquote matches are reported
   as `info` with `quoted: true` and cost no score, while unquoted usage keeps its normal severity.
   This closes the top rule-improvement backlog item from the 2026-12-14 review. Ships in the npm
   `0.2.4` release.

## Verification

`pnpm -r typecheck && pnpm -r test && pnpm -r build` pass. The suite is core 123, MCP server 82,
quota router 46, growth agent 81 (332 total). New tests cover the drafting route and
70% guard, Dev.to publish/list/reply/validation/dry-run, the full Bluesky session/post/thread/
notification/reply/401 path, feedback-loop wiring, and the status report. `pnpm handoff:status`
exits `0` on empty queues and on well-formed tasks, and exits `1` only for malformed task files
(verified with temporary samples; frontmatter parsing has no new dependency).

# TransCreate Copilot v0.2.3 — persona schema, negation-aware signup rule, security policy

Patch release for the deterministic MCP server. No tool was added or removed. The fixes come from
self-testing the published package against real client calls and real Show HN copy.

## What changed

1. **`manage_creator_persona` now advertises its real input schema.** The tool used to register a
   zod discriminated union directly, which the MCP SDK serialised to
   `{"type":"object","properties":{}}`; clients saw no parameters. `tools/list` now returns a flat
   object with an `operation` enum (`get`, `set`, `merge`), an optional full `persona` object, and an
   optional `patch` object with the real fields. Execution still validates the strict get/set/merge
   contract with the discriminated union, and runtime behavior is unchanged: atomic writes, `0600`
   permissions, `TRANSCREATE_HOME` override, and the unremovable “never fabricate facts” constraint.
2. **The HN signup-wall rule understands negation.** `audit_social_post` no longer treats
   “No signup wall, no waitlist, no account” as a gate. A clause-scoped window (up to 40 characters
   before the keyword, stopped by punctuation and words such as `but`/`yet`) suppresses a match when
   `no`, `not`, `without`, `zero`, `never`, `isn't`, or `doesn't` appears in the same clause. The same
   filter applies to sales-pressure terms, so a negated gate is not scored as an ad. Real gates
   (“Sign up to try it”, “Join the waitlist”, “Request a demo”) still return
   `hackernews.signup-wall` as critical, and “No waitlist, but you must sign up…” still fails on the
   unnegated gate.
3. **New `SECURITY.md`.** Supported versions (`0.2.x`), private reporting through a GitHub security
   advisory, the no-server/no-key/no-LLM design, local persona storage, response expectations, and a
   warning not to paste API keys into issues. Prompt injection inside audited text is treated as
   data, not instructions.
4. **Docs match the npm release.** Both READMEs carry an npm version badge, Way A now states that
   `npx -y transcreate-mcp-server` works today instead of “once published”, and Way B remains the
   local source build. All packages and current-version references are `0.2.3`; `serverInfo` reads
   the version from `package.json`.

## Before and after

Negated Show HN copy (was a false positive):

```text
Show HN: A tiny static site generator for notes

No signup wall, no waitlist, no account. The demo is the repo itself.
```

- v0.2.2: 45/100, fail — 3 critical: two `hackernews.signup-wall` hits and `platform.salesy-ratio`.
- v0.2.3: 100/100, pass — no issues.

Real gates still fail as critical:

| Copy | v0.2.3 |
| --- | --- |
| `Show HN: A launch checker. Sign up to try it.` | 62/100, fail — `hackernews.signup-wall` critical |
| `Show HN: A launch checker. Join the waitlist.` | 64/100, fail — `hackernews.signup-wall` critical |
| `Show HN: A launch checker. Request a demo.` | 87/100, fail — `hackernews.signup-wall` critical |
| `Show HN: A notes tool. No waitlist, but you must sign up to see the demo.` | 77/100, fail — `hackernews.signup-wall` critical on the unnegated gate |

## Install

Way A — npx, available now:

```sh
claude mcp add transcreate -- npx -y transcreate-mcp-server
```

```json
{
  "mcp": {
    "servers": {
      "transcreate": { "type": "local", "command": ["npx", "-y", "transcreate-mcp-server"] }
    }
  }
}
```

Cursor uses the same idea with `"command": "npx"` and `"args": ["-y", "transcreate-mcp-server"]`.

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

The suite grows to core 119, MCP server 69, quota router 30, growth agent 55 (273 total). New MCP
tests cover the advertised persona schema (`operation` enum plus `persona` and `patch` properties),
the negated Show HN copy above, each real gate, and the mixed negated-then-real case.
`packages/mcp-server/dist/bin.js` is rebuilt: the stdio handshake reports `serverInfo.version`
`0.2.3` and `tools/list` returns the full persona schema.

---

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

Way A — npx, once `transcreate-mcp-server` is on npm:

```sh
claude mcp add transcreate -- npx -y transcreate-mcp-server
```

```json
{
  "mcp": {
    "servers": {
      "transcreate": { "type": "local", "command": ["npx", "-y", "transcreate-mcp-server"] }
    }
  }
}
```

Cursor uses the same idea with `"command": "npx"` and `"args": ["-y", "transcreate-mcp-server"]`.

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

- **Zero-config npx.** `transcreate-mcp-server` is publishable: `bin` points at `dist/bin.js`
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
claude mcp add transcreate -- npx -y transcreate-mcp-server
```

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "npx",
      "args": ["-y", "transcreate-mcp-server"]
    }
  }
}
```

Way B — local source build:

```sh
pnpm install
pnpm --filter transcreate-mcp-server build
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

The npx path needs `transcreate-mcp-server@0.2.1` on npm; before that release, use the local build.
For OpenCode use `"command": ["npx", "-y", "transcreate-mcp-server"]` with `"type": "local"`. Full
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

- **New `transcreate-mcp-server`.** A stdio MCP server built on the official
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
pnpm --filter transcreate-mcp-server test
```

See `README.md` for tool contracts and the launch checklist. The previous v0.1.0 extension release
is retained in `archive/extension` and `docs/store/` as historical material.
