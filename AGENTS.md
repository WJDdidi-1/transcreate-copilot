# TransCreate Copilot — agent instructions

This repository is a cross-cultural transcreation Skill and a deterministic stdio MCP server
(`transcreate-mcp-server`). The host agent supplies the model; this project supplies the rules.

## Autonomy contract

All work is executed end-to-end by the bot: features, bug fixes, dependencies, CI, tests, demo
re-recording, docs, release notes, commits, pushes, PRs, and merges. Do not stop mid-way to ask for
confirmation.

Interrupt the owner only for three hard blockers:

1. a human browser action: registration, captcha, or 2FA approval (e.g. npm staged-publish);
2. a required external API key missing from `.env` that no local CLI can obtain;
3. an irreversible destructive action that can lose data (remote repo deletion, history overwrite).

Public posting, article publishing, replies, issue creation, PRs and merges are autonomous: pick the
highest-value action, execute, verify, report. Never present option lists or ask "shall I proceed".

When the loop is green, send a short result brief: what changed, verification data, live links. See
`.orca/WORKFLOW.md` for the full operating loop, including the T1/T2/T3 routing table.

## Cross-tab handoff bus (Orca)

Orca opens several agent tabs on this one worktree: `OpenCode Chat`, `Antigravity Chat` (Gemini 4
Hydrogen and Claude/GPT), `ZCode`, `DeepSeek Harness`, `Cursor`, `Codex`. They do not share context,
so work moves between them as local files under `.orca/handoff/`. Protocol:
[`.orca/handoff/README.md`](.orca/handoff/README.md); operating rules: `.orca/WORKFLOW.md` §9.

**First action rule.** On any incoming message or scheduled inspection, before anything else, scan
`.orca/handoff/` for tasks addressed to your agent/model, claim the oldest `pending` one atomically
(write `.<name>.claim.tmp`, then rename over the task, setting `status: claimed`, `claimed_by`,
`claimed_at`), and process it before new work. OpenCode reads `to-opencode/`, Antigravity reads
`to-antigravity/`, ZCode reads `to-zcode/`. When finished, write the deliverable to `output_path`,
set `status: completed`, and move the task to `to-opencode/`; OpenCode verifies and archives it.

**Division of labour.** OpenCode: coding, tests, CI, Git/PR, `audit_social_post`, publishing,
archiving. Antigravity: outbound copy with `Gemini 4 Hydrogen` (`gemini-4-hydrogen`); architecture and
security review with `Claude/GPT`. ZCode: bulk code, large test generation, long-context work, and
burst compute (GLM-5.4 max); never routine edits or copy.

**Quota snapshot (2026-12-11, not a promise).** Codex 5h 100% → avoid. OpenCode 12%/24% → routine
builds. Antigravity Gemini 5h 0% and Claude/GPT 5h 0% → copy and high-value review. Re-read the live
dashboards or `.orca/quota-state.json` before dispatching.

**Headless shortcut.** Check `command -v claude codex gemini`. If a non-interactive CLI exists
(`claude -p`, `codex exec`, `gemini -p`) and its quota is healthy, the sender may call it directly
and record the result; otherwise queue the task. `pnpm handoff:status` lists availability without
executing anything.

The bus is local files only: no daemon, no socket, no network.

## Execution lanes (reuse, batch, one window)

The full roster is [`.orca/agents/LANES.md`](.orca/agents/LANES.md).

- **Reuse before spawning.** Check `orca bot work list` and `orca worktree ps` first. If a live
  worker or persistent tab already owns the work, send to it. `worker-start` is for isolation or a
  genuinely free parallel slot, not for every task.
- **Batch handoff tasks.** A lane processes every pending card in one session and loops until its
  queue is empty. Never start one worker per task.
- **One window per batch.** The scheduled `Handoff dispatch` (daily 09:45) starts at most one worker
  per non-empty queue and stays silent when the queues are empty. Close finished automation terminals.
- **Route by task.** Routine code → OpenCode Go. Copy → Antigravity Gemini 4 Hydrogen. Architecture
  and security → Antigravity Claude/GPT. Bulk refactors, large test generation and long-context code
  → **ZCode with GLM-5.4 max** (while weekly < 75% and 5h < 60%).
- **State lives in files.** Handoff cards, items, commits and `docs/learning-log.md` are the durable
  context, not any single chat.

## Outbound drafting chain (required)

Every outbound draft — post, article, or reply — follows this order. Do not skip a step and do not
let `growth-agent` draft on its own.

1. **Draft on Gemini 4 Hydrogen.** Use the Antigravity Chat tab model
   `antigravity/gemini-4-hydrogen` (`model=gemini-4-hydrogen`) together with the `transcreate-social`
   Skill, `get_platform_playbook`, and `manage_creator_persona`. The quota router exposes this as the
   `post_drafting` intent (`routePostDrafting()`, `.orca/routing.json` `intents`). When the
   Antigravity Gemini h5 **or** weekly window is at or above the 70% guard, drafting falls back to
   `opencode-go/gemini-4-argon`, the only Gemini inside OpenCode; when Argon is also at or above 70%,
   the route is `local-static-fallback`.
2. **Pass the audit gate.** The draft must pass `audit_social_post` with **score >= 85 and
   `pass: true`**. A failing draft is revised in the session; it is never handed off.
3. **Then publish.** Only a gated draft goes to `growth-agent`, which posts or replies with
   `DRY_RUN`/`AUTO_REPLY` rules unchanged.

Model naming: Gemini 4 Hydrogen is real and runs in Orca's Antigravity Chat tab as
`gemini-4-hydrogen`; the exact call target is `antigravity/gemini-4-hydrogen`. It is not an OpenCode
model — that provider only lists `gemini-4-argon`, which is why the model list alone looked
misleading. `opencode-go/gemini-4-argon` is the fallback whenever Antigravity quota is at or above
the guard. Never invent a `gemini-hydrogen` id.

## Definition of done

1. `pnpm -r typecheck && pnpm -r test && pnpm -r build` pass.
2. CI is green on `main`.
3. `README.md` and `README_ZH.md` stay in sync; `RELEASE_NOTES.md` updated for user-facing changes.
4. `docs/demo.gif` re-recorded (`vhs docs/demo.tape`) when CLI behavior or install flow changes,
   kept under 2 MB.
5. Pushed to `origin/main`; tag/release for user-facing releases.
6. `docs/learning-log.md` updated when a run teaches something; the weekly review loop in
   `.orca/WORKFLOW.md` §8 is followed.

## Layout

- `packages/mcp-server` — stdio MCP server, four deterministic tools (npm `transcreate-mcp-server`).
- `packages/core` — platform rules, blacklist, text helpers (browser-safe, no Node APIs).
- `packages/skill/transcreate-social` — the Agent Skill and platform references.
- `packages/quota-router`, `packages/growth-agent` — optional internal automation.
- `archive/extension` — retired Chrome extension, history only.

## Commands

```sh
pnpm install
pnpm -r typecheck && pnpm -r test && pnpm -r build
node scripts/demo-audit.mjs   # terminal demo used by docs/demo.gif
vhs docs/demo.tape            # re-record the demo
pnpm handoff:status           # cross-tab handoff queues and headless CLI availability
```

Never commit secrets, `.env`, build output, or `node_modules`.
