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
tasks. Antigravity: copy with `Gemini 4 Hydrogen`, architecture/security review with `Claude/GPT`.
ZCode: burst compute only.

**Dispatch.** Quota is read live (dashboards or `.orca/quota-state.json`); the snapshot in
`.orca/WORKFLOW.md` §9.4 is orientation only. Before queuing, check `command -v claude codex gemini`
and use a healthy non-interactive CLI directly when one exists; otherwise use the queue.

```sh
pnpm handoff:status          # queues, oldest pending age, ids/models/status, malformed files
pnpm handoff:status --json
```

Malformed task files exit `1`; empty queues exit `0`.
