# Cross-tab handoff bus

Orca runs several agent tabs against this one worktree: **OpenCode Chat**, **Antigravity Chat**
(Gemini 4 Hydrogen and Claude/GPT), **ZCode**, **DeepSeek Harness**, **Cursor**, **Codex**. They do
not share a context window, so the handoff between them is a set of local files.

This bus is local files only. There is no daemon, no socket, no network call, and no database. An
agent reads a directory, writes a file, and renames it. That is the whole mechanism, which is why it
survives tab restarts and works offline.

## Queues

```
.orca/handoff/
├── README.md            this protocol
├── to-antigravity/      copywriting, architecture/security review
├── to-opencode/         coding, tests, CI, Git/PR, audit, publishing
├── to-zcode/            burst compute when OpenCode is tapped out
└── archive/             verified and finished tasks, kept for the audit trail
```

One queue per target agent. A sender writes into the *target's* queue; it never writes into
`archive/` (only OpenCode archives, after verification).

Runtime task files are git-ignored; `.gitkeep` and this README are tracked. A fresh clone therefore
has all four directories and no tasks.

## Task file

Filename: `<UTC yyyymmddThhmmss>-<short-id>.md`, for example `20261211T091500-a1b2c3.md`.
The timestamp is UTC and sorts lexicographically, so the oldest pending task is just the first
`pending` file in name order. Keep `<short-id>` to 4–12 characters from `[a-z0-9]`.

```markdown
---
id: a1b2c3
from_agent: opencode
target_agent: antigravity
preferred_model: Gemini 4 Hydrogen   # Antigravity Chat model id: gemini-4-hydrogen
task_type: copywriting
context_files:
  - campaigns/v0.2-launch/x-thread.md
  - packages/skill/transcreate-social/SKILL.md
output_path: campaigns/v0.2-launch/x-thread.handoff.md
status: pending
priority: high
created_at: 2026-12-11T09:15:00Z
notes: Two variants, one for the builder audience.
---

## Goal

Rewrite the X thread so it reads like a person who actually shipped this.

## Context

The current draft was written by a non-native speaker. Keep the claim about deterministic rules;
do not add metrics we do not have.

## Acceptance

- Passes `audit_social_post` with score >= 85 and `pass: true`.
- Under 280 characters per post, no hashtag stuffing.
- No invented numbers, no "game-changer" register.

## Output

Write the deliverable to `output_path`, set `status: completed` plus `completed_at`, then move this
file to `to-opencode/` with a one-line summary appended under `## Result`.
```

### Batch processing (required)

A lane session processes **every** pending task in its queue, oldest first, and loops until the queue
is empty. The scheduled `Handoff dispatch` starts at most one worker per non-empty queue; never one
worker per task card. If a session is woken for one task and more are pending, it keeps going. When
the queue is empty, the session stops; do not leave duplicate windows open.

### Frontmatter fields

Required, exactly these eight:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Matches `<short-id>` in the filename. |
| `from_agent` | string | `opencode`, `antigravity`, `zcode`, `codex`, or `human`. |
| `target_agent` | string | `opencode`, `antigravity`, or `zcode`. Must match the queue. |
| `preferred_model` | string | See the model table below. |
| `task_type` | enum | `copywriting \| architecture_review \| security_review \| coding \| research \| release`. |
| `context_files` | list | Repo-relative paths the receiver must read. Empty list is allowed. |
| `output_path` | string | Repo-relative path for the deliverable. Never `output_path: null`. |
| `status` | enum | `pending \| claimed \| completed \| blocked`. |

Optional: `priority` (`high \| normal \| low`), `created_at`, `claimed_by`, `claimed_at`,
`completed_at`, `notes`.

The parser in `scripts/handoff-status.mjs` reads a deliberately small YAML subset: `key: value`
scalars, `key:` followed by `  - item` block lists, and inline `[a, b]` lists. Quotes around scalars
are stripped. Nested maps are not supported and are reported as malformed — use `notes` instead.

### Preferred model

| Work | `preferred_model` | Why |
| --- | --- | --- |
| Outbound copy, transcreation, replies | `Gemini 4 Hydrogen` | Antigravity Chat tab model `gemini-4-hydrogen` (call target `antigravity/gemini-4-hydrogen`); it is the copy pool and its 5h quota is usually free. `opencode-go/gemini-4-argon` is only the fallback when Antigravity Gemini is at or above its 70% guard. |
| Architecture and security review | `Claude/GPT` | Different model family from the author, and scarce quota is reserved for reviews that block a merge. |
| Coding, tests, CI, Git, docs | `opencode-go` | Main execution pool. |
| Bulk code, large test generation, long-context work | `zcode-max` | ZCode tab runs **GLM-5.4 max** by default; weekly-protected, use while weekly < 75% and 5h < 60%. |
| Burst compute | `zcode-max` | Same ZCode lane, only when OpenCode is tapped out. |
| Zero-cost static pass | `local-static-fallback` | Deterministic rules, no model call. |

Record the label the owner uses (`Gemini 4 Hydrogen`), even where the provider exposes a different id.
`preferred_model: Gemini 4 Hydrogen` means the Antigravity Chat tab model **`gemini-4-hydrogen`**
(call target `antigravity/gemini-4-hydrogen`); the receiving tab resolves it. It is never
`opencode-go/gemini-4-argon` unless Antigravity Gemini is at or above the 70% guard, in which case
the router records the fallback in the usage log.

## Lifecycle

1. **Send.** The sender writes the task into the target queue with `status: pending`. Write to a
   temp file in the same directory first, then rename, so a reader never sees half a file.
2. **Claim.** The target agent's **first action on any message or scheduled inspection** is to scan
   its queue, take the oldest `pending` task, and claim it atomically:
   - write the updated content (with `status: claimed`, `claimed_by`, `claimed_at`) to
     `.orca/handoff/<queue>/.<name>.claim.tmp`;
   - `rename(2)` it over the original path. Rename within one directory is atomic on APFS, ext4, and
     NTFS, so two tabs racing on the same file produce exactly one winner;
   - if the rename fails because the file vanished, another tab won: move to the next `pending`
     file. Never edit a task in place and never claim by rewriting the YAML body.
3. **Work.** Read every path in `context_files` before starting. Do not expand scope beyond
   `## Goal` and `## Acceptance`.
4. **Deliver.** Write the deliverable to `output_path`, set `status: completed`, `completed_at`, and
   append `## Result` with a one-line summary and the audit score when the task was copy. Then move
   the task file to `to-opencode/`. If the work cannot be finished, set `status: blocked` and explain
   in `notes` — a blocked task stays visible instead of silently disappearing.
5. **Verify and archive.** OpenCode checks the deliverable against `## Acceptance` (for copy: the
   `audit_social_post` gate, score >= 85 and `pass: true`), then moves the task to `archive/`. If
   verification fails, OpenCode rewrites `status: blocked`, adds the failing check to `notes`, and
   moves it back into the worker's queue for another pass.

A task older than its queue's SLA without a claim is an escalation, not a queue to keep waiting in:
mention it in the next result brief.

## Quota-aware dispatch

Snapshot taken 2026-12-11, from the owner's dashboards. Read the live values before dispatching;
`.orca/quota-state.json` (git-ignored, written by `pnpm quota:update`) wins when it exists and is
younger than 24 hours.

| Pool | Snapshot | Dispatch rule |
| --- | --- | --- |
| Codex | 5h 100% | Avoid. Do not queue work here while exhausted. |
| OpenCode | 12% 5h, 24% weekly | Routine builds, coding, Git, CI. |
| Antigravity Gemini | 5h 0% | Copy, transcreation, replies. |
| Antigravity Claude/GPT | 5h 0% | Architecture and security review that blocks a merge. |
| ZCode Max | — | Burst only: OpenCode 5h > 85%, ZCode weekly < 75% and 5h < 60%. |

The table is a snapshot, not a promise. The hard thresholds and fallbacks live in
`.orca/WORKFLOW.md` §1 and `.orca/routing.json`; this bus never hardcodes a secret or a key.

## Headless shortcut

Before writing a task file, check whether a non-interactive CLI can do the work directly:

```sh
command -v claude codex gemini
```

If a suitable CLI exists on `PATH`, supports non-interactive mode (`claude -p "<prompt>"`,
`codex exec "<prompt>"`, `gemini -p "<prompt>"`), and its quota is healthy, the sender may call it
inline and record the result — the task file then goes straight to `archive/` with
`status: completed` and the command in `notes`. Otherwise use the queue.

`pnpm handoff:status` prints which of the three CLIs are present without executing them. On a machine
where none is installed, every handoff goes through the file queue; that is a normal state.

## Inspecting the bus

```sh
pnpm handoff:status          # human summary: per-queue counts, oldest pending age, ids/models/status
pnpm handoff:status --json
```

Exit code is non-zero only when a task file is malformed (bad frontmatter, missing required field,
unknown `status` or `task_type`, `target_agent` that does not match its queue). An empty queue is
healthy and exits `0`, so the command is safe in CI.
