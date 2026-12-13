# TransCreate Copilot — Claude Code notes

Read `AGENTS.md` for the project map and `.orca/WORKFLOW.md` for the operating loop.

Short version: the bot runs the whole loop (code, tests, CI, docs, demo, commits, PRs, merges) and
asks the owner only for external 2FA approvals, public posting risk control, or a genuine product
decision. Definition of done is `pnpm -r typecheck && pnpm -r test && pnpm -r build` green, CI green,
bilingual docs updated, and `docs/demo.gif` current when the CLI or install flow changes.

## Cross-tab handoff bus (Orca)

Several agent tabs share this worktree: `OpenCode Chat`, `Antigravity Chat` (Gemini 4 Hydrogen and
Claude/GPT), `ZCode`, `DeepSeek Harness`, `Cursor`, `Codex`. Handoff is local files under
`.orca/handoff/`; the protocol is `.orca/handoff/README.md`, the operating rules are `.orca/WORKFLOW.md`
§9, and the bus has no daemon, socket or network dependency.

**First action rule.** On any incoming message or scheduled inspection, scan
`.orca/handoff/to-opencode/` for `pending` tasks addressed to OpenCode, claim the oldest one
atomically (temp file in the same directory, then `rename(2)` over the task with `status: claimed`,
`claimed_by`, `claimed_at`), and finish it before anything else. Antigravity and ZCode apply the same
rule to `to-antigravity/` and `to-zcode/`.

**Roles.** OpenCode: coding, tests, CI, Git/PR, `audit_social_post`, publishing, archiving verified
tasks. Antigravity: outbound copy with `Gemini 4 Hydrogen` (`gemini-4-hydrogen` in the Antigravity
Chat tab), architecture/security review with `Claude/GPT`. ZCode: bulk code, large test generation,
long-context work and burst compute (GLM-5.4 max); never routine edits or copy.

**Outbound drafting route.** `post_drafting` targets `antigravity/gemini-4-hydrogen` first. Only when
the Antigravity Gemini h5 or weekly window is at or above the 70% guard does it fall back to
`opencode-go/gemini-4-argon` (the only Gemini inside OpenCode), then to `local-static-fallback`. Every
draft still has to pass `audit_social_post` at score >= 85 with `pass: true` before `growth-agent`
sends it. Run `pnpm quota:check` to see the live choice.

**Dispatch.** Quota is read live (dashboards or `.orca/quota-state.json`); the snapshot in
`.orca/WORKFLOW.md` §9.4 is orientation only. Before queuing, check `command -v claude codex gemini`
and use a healthy non-interactive CLI directly when one exists; otherwise use the queue.

```sh
pnpm handoff:status          # queues, oldest pending age, ids/models/status, malformed files
pnpm handoff:status --json
```

Malformed task files exit `1`; empty queues exit `0`.

## Execution lanes (reuse, batch, one window)

Full roster: `.orca/agents/LANES.md`.

- Reuse a live lane before starting a worker; `worker-start` is for isolation or a free parallel slot.
- Batch every pending handoff card into one session; never one worker per task.
- One window per batch. The daily 09:45 `Handoff dispatch` starts at most one worker per non-empty
  queue and stays silent when queues are empty.
- Route by task: routine → OpenCode Go; copy → Antigravity Gemini 4 Hydrogen; architecture/security →
  Antigravity Claude/GPT; bulk refactors, large test generation and long-context code → ZCode with
  GLM-5.4 max while weekly < 75% and 5h < 60%.
