# TransCreate Copilot workflow

This is the operating loop for the repository. It exists because the owner shares three paid AI
subscriptions with other projects: quota is a product constraint, not an optimization.

## 0. Bot-first autonomy contract

All work in this repository is executed end-to-end by the bot. That includes requirements,
features, bug fixes, dependency and CI changes, test runs, demo re-recording, documentation,
release notes, commits, pushes, PR creation, and merges.

The owner is interrupted only for three hard blockers:

1. **a human browser action** — account registration, captcha, or 2FA approval (for example npm
   staged-publish approval);
2. **a required external API key** that is missing from `.env` and cannot be obtained through a
   local CLI;
3. **an irreversible destructive action** — deleting a remote repository, or force-overwriting
   history in a way that loses data.

Public posting, article publishing, replies, issue creation, PRs and merges are autonomous: decide
on the highest-value action, execute it, verify, and report. Never stop to present options.

Everything else runs to completion first. Only when the whole loop is green does the bot send a
short result brief: what changed, verification data, and live links.

### Model routing (autonomous)

| Tier | Work | Default | Guard / fallback |
| --- | --- | --- | --- |
| T1 | routine code, bug fixes, tests, CI, Git/PR merges, scheduled checks | OpenCode Go | while 5h < 80% and 30d < 85% |
| T2 | outbound copy, transcreation, articles, reply drafts | Antigravity Chat: `gemini-4-hydrogen` | `opencode-go/gemini-4-argon` when Antigravity Gemini 5h or weekly is at or above 70%, else local static rules; Antigravity Pro for architecture changes or two consecutive failures |
| T3 | burst compute | ZCode Max | only when OpenCode Go 5h > 85% and ZCode weekly < 75% and 5h < 60% |

Actual model ids are mandatory. Gemini 4 Hydrogen runs in the Antigravity Chat tab as
`gemini-4-hydrogen` (exact call target `antigravity/gemini-4-hydrogen`); OpenCode's `gemini-4-argon`
is the fallback, not the primary route. Never invent a `gemini-hydrogen` id.

Definition of done for any change:

1. `pnpm -r typecheck && pnpm -r test && pnpm -r build` pass locally;
2. CI is green on `main`;
3. docs and `RELEASE_NOTES.md` reflect the change;
4. `docs/demo.gif` is re-recorded when CLI behavior or the install flow changes (keep it under
   2 MB, `vhs docs/demo.tape`);
5. the change is pushed, and a release/tag exists when the change is user-facing.

## 1. The four quota policies

These are encoded in `packages/quota-router` and mirrored in `.orca/routing.json`.

### OpenCode Go — main execution pool (Builder)

Default for coding, dependency work, unit tests, file generation, and routine fixes. Degrade only
when **5h usage > 80%** or **30d usage > 85%**.

### Antigravity Pro — high-value reviewer only (tight quota)

Trigger at exactly three nodes:

1. Critical security/architecture diff review before merging a release PR.
2. Final English/cross-cultural copy review before a public launch.
3. Escalation when OpenCode Go fails twice in a row on the same error.

If Antigravity 5h **or** weekly usage is **>= 70%**, skip the non-blocking LLM review and use the
local static rule engine. The 70% skip does not apply to the blocking security review or the
two-failure escalation; those are explicit, rare, and worth the spend.

### Gemini 4 Hydrogen — outbound drafting pool

Outbound posts, articles, and replies are drafted in the Antigravity Chat tab on
`gemini-4-hydrogen` (call target `antigravity/gemini-4-hydrogen`). The guard is the same 70% idea as
Antigravity Pro: at or above 70% on the h5 or weekly window, drafting falls back to
`opencode-go/gemini-4-argon`, then to `local-static-fallback`. See §5.1 for the required chain.

### ZCode / Z.ai Max — weekly-protected, 5h emergency pool

When weekly usage is **>= 75%**, ordinary tasks are forbidden. ZCode is a burst-build backup only
when all of these hold:

- OpenCode Go is tapped out (5h > 80% or 30d > 85%);
- ZCode weekly remaining > 25% (weekly used < 75%);
- ZCode 5h remaining > 40% (5h used < 60%).

Otherwise the router uses `local-static-fallback`.

## 2. Quota state and safe defaults

Live state lives in `.orca/quota-state.json` (git-ignored) and is written by `pnpm quota:update`.
A tracked example is at `.orca/quota-state.example.json`. The usage log is
`.orca/usage-log.jsonl` (append-only, git-ignored).

When the snapshot is missing, corrupt, or older than **24 hours**, the router uses safe defaults
instead of assuming free quota:

| Platform | 5h | weekly | 30d | Consequence |
| --- | --- | --- | --- | --- |
| opencode-go | 50% | 50% | 50% | Builder has headroom |
| antigravity-pro | 70% | 70% | 50% | Non-blocking review skips |
| zcode-max | 60% | 75% | 50% | Weekly protection active, no burst |
| antigravity-gemini | 50% | 50% | 50% | Gemini 4 Hydrogen drafting available |
| gemini (argon fallback) | 50% | 50% | 50% | Fallback drafting available |

```sh
pnpm quota:check
pnpm quota:update -- --opencode-5h 62 --opencode-week 40 --opencode-30d 30 \
  --antigravity-5h 25 --antigravity-week 55 --zcode-5h 30 --zcode-week 80 \
  --hydrogen-5h 0 --hydrogen-week 5 --gemini-5h 5 --gemini-week 5
```

Partial updates keep existing values. `quota:check` prints the levels, active protections, the
recommended route for T1/T2/T3, and the `post_drafting` route. Both commands append to the usage log.

Route one task without side effects beyond the log:

```sh
node packages/quota-router/dist/cli.js route --tier T3_CRITICAL_FIX --failures 2 --json
node packages/quota-router/dist/cli.js route --tier T3_CRITICAL_FIX --review security --json
```

## 3. The end-to-end loop

### Step 0 — environment

```sh
node --version   # >= 22.12
pnpm install
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

### Step 1 — branch

Use `scripts/auto-merge.sh`, or branch manually with a `feat/` or `fix/` prefix. Never code on a
dirty `main`.

### Step 2 — code

- `@transcreate/core` stays browser-safe: no `node:fs`, no `node:path`, no `process`.
- Node-only work belongs in `@transcreate/quota-router` or `@transcreate/growth-agent`.
- TypeScript strict. No new runtime dependency unless it is genuinely load-bearing.

### Step 3 — local static gate (zero cost)

```sh
pnpm -r typecheck
pnpm -r test
pnpm --filter @transcreate/core build
node scripts/deai-scan.mjs campaigns
```

The de-AI scan imports the single blacklist from `@transcreate/core`; never duplicate the phrase
list in a shell script. It defaults to `campaigns/` because that is publishable copy. Pass explicit
paths for other copy.

### Step 4 — pull request

```sh
git push -u origin feat/my-change
gh pr create --fill --label auto-merge
```

Never push directly to `main` after the initial bootstrap. The `auto-merge` label plus green checks
enables the workflow in `.github/workflows/auto-merge.yml`.

### Step 5 — quota-aware review

```sh
./scripts/multi-model-review.sh
```

The script always runs the zero-cost gate first. Then:

- If Antigravity 5h and weekly are both **< 70%**, it writes `.orca/review-prompt.md`, prints the
  exact `orca agent launch` command for **TransCreate-Reviewer**, and exits `0`.
- On quota pressure it prints `local-static-fallback`, skips the paid review, and exits `3`.
- A failed zero-cost gate exits `1`; a tooling error exits `2`.

Do not launch the reviewer on exit `3`. The local rule engine plus the static scan is the review.

### Step 6 — squash merge

After a `PASS` verdict:

```sh
gh pr merge <number> --squash --delete-branch
```

`scripts/auto-merge.sh` does branch → gate → PR → merge in one command and uses `--auto` when the
repository supports it. Red checks are never merged.

### Step 7 — campaign / release

```sh
pnpm growth:campaign        # regenerate campaigns/v0.1-launch/
pnpm growth:poll            # read new feedback; DRY_RUN by default
./scripts/multi-model-review.sh campaigns
```

Public copy gets the T2 review. A release tag gets the T3 security review only when the diff
touches credentials, quota policy, or the public API surface.

## 4. Reviewer budget rules

`TransCreate-Reviewer` is bound to Antigravity Pro and lives in
`.orca/agents/transcreate-reviewer/`.

- First line is exactly `PASS` or `BLOCK`.
- Maximum 200 words and 5 blocking items.
- Line-level suggestions only: `path:line — issue — concrete fix`.
- No essays, no restating the diff, no praise, no re-running the gate.
- Blocks only on secrets, injection, quota-policy regressions, Node imports in core, invented
  facts in launch copy, or platform-rule violations that would get the post removed.

The full template and launch commands are in that folder's `README.md`.

## 5. Growth loop

### 5.1 Drafting chain (required, in this order)

1. **Draft on Gemini 4 Hydrogen in the Antigravity Chat tab.** Combine
   `antigravity/gemini-4-hydrogen` (`model=gemini-4-hydrogen`) with the `transcreate-social` Skill,
   `get_platform_playbook`, and `manage_creator_persona`. The router intent is `post_drafting`
   (`routePostDrafting()`); `.orca/routing.json` names the platform/policy `antigravity-gemini` with
   `alias: "Gemini 4 Hydrogen"`.
2. **Quota guard.** Drafting stays on Hydrogen while both the h5 and weekly windows are below 70%
   (the guard fires at or above 70%, the same protection idea as Antigravity Pro). At or above 70%
   on either window, fall back to `opencode-go/gemini-4-argon`, the only Gemini inside OpenCode.
   If the Argon h5 or weekly window is also at or above 70%, use `local-static-fallback`. T1/T2/T3
   coding routes are unchanged.
3. **Audit gate.** The draft must pass `audit_social_post` with **score >= 85 and `pass: true`**.
   A draft below the gate is revised in the session; it is never handed to `growth-agent`.
4. **Then publish.** Only a gated draft is handed to `growth-agent`, which applies the normal
   `DRY_RUN` / `AUTO_REPLY` rules. Under Full-Autonomy Mode, public posting is autonomous: publish,
   verify the live URL, and include it in the result brief.

Model naming: Gemini 4 Hydrogen is real. Orca's Antigravity Chat tab exposes it as
`model=gemini-4-hydrogen`, confirmed by `orca orchestration worker-start --agent antigravity`
(`model=gemini-4-hydrogen effort=medium`); the call target the router returns is
`antigravity/gemini-4-hydrogen`. It is not an OpenCode model, which is exactly why
`tools.opencode.models` looked like it did not exist: that list only covers the OpenCode provider.
`opencode-go/gemini-4-argon` is the fallback for when Antigravity quota is at or above the guard.
Do not invent a `gemini-hydrogen` id.

### 5.2 Loop

1. `pnpm growth:campaign` regenerates first-wave copy for X, Reddit, Dev.to, V2EX, and 小红书.
   Every file in `campaigns/` must clear the 85 audit gate before it is published.
2. Publish autonomously once the gate passes; write the resulting article/post ID back into `.env`
   (for example `DEVTO_ARTICLE_ID`) so comment polling can start.
3. `pnpm growth:status` reports which connectors are configured and reachable. It prints no secret
   values, and a missing key is a normal "not configured" line, not an error.
4. `pnpm growth:poll` polls mentions/replies/comments. Intent classification is local-first; only
   ambiguous items escalate to OpenCode Go at `T1_ROUTINE`.
5. `pnpm growth:poll` also polls Bluesky `mention`/`reply` notifications through
   `app.bsky.notification.listNotifications`; actionable items follow the same fixture, GitHub
   issue, and `.orca/inbox/` path as every other platform.
6. Real bugs, feature requests, and "translation feels off" reports are appended to
   `packages/core/tests/fixtures/feedback-regressions.json`, opened as a GitHub issue labelled
   `[Auto-Feedback]` (when `DRY_RUN=false`), and written to `.orca/inbox/` as a token-frugal fix
   task.
7. The next worker picks up `.orca/inbox/*.md`, runs the loop from Step 1.

`DRY_RUN=true` is the default. `AUTO_REPLY=true` is required to send anything. Under Full-Autonomy
Mode the bot may set it after a dry run shows clean drafts; public replies still pass the 85 audit
gate.

### 5.3 Scheduled routines

- **Daily 09:30 — Daily growth poll.** Runs `pnpm growth:poll`, drafts replies under the 85 gate,
  files `[Auto-Feedback]` issues, and reports only when something happened.
- **Monday 10:00 — Weekly review.** Runs §8 end to end and appends to `docs/learning-log.md`.
- **Monday 11:00 — Release train (npm + GitHub).** If `main` has commits newer than the last tag and
  the version is already on npm, bumps the patch version, moves the `RELEASE_NOTES.md` Unreleased
  section under the new version, updates README test counts, runs the full checks, commits, tags and
  pushes, stages `npm publish` (the owner's 2FA approval is the only blocker), and creates the GitHub
  release once the npm version is live. It never publishes a red build.

### 5.4 Feedback cadence

Daily 09:30 poll finds real interactions and files `[Auto-Feedback]` issues; T1 workers fix and merge
the ones that matter; the Monday 10:00 weekly review turns lessons into rules and tests; the 11:00
release train ships whatever accumulated. Feedback that changes a rule always carries a test.
- **Daily 09:45 — Handoff dispatch.** Checks every queue and starts **at most one worker per
  non-empty queue**; that session batches all pending tasks for the lane instead of opening a window
  per task. Empty queues produce no window.

## 6. GitHub settings required for auto-merge

- Repository setting: allow auto-merge, allow squash merging, automatically delete head branches.
- Branch protection on `main`: require the `CI / Typecheck, test, build` check, require a pull
  request, and (optionally) require one approval.
- Label `auto-merge` exists. Alternatively set repository variable `AUTO_MERGE_ENABLED=true`.
- Workflow permissions: read/write for contents and pull requests (declared in the workflow).

## 7. What is tracked

| Path | Tracked? | Why |
| --- | --- | --- |
| `.orca/routing.json` | yes | Machine-readable policy. |
| `.orca/quota-state.example.json` | yes | Safe starting point with a fixed example timestamp. |
| `.orca/quota-state.json` | no | Live, machine-specific water levels. |
| `.orca/usage-log.jsonl` | no | Append-only local history. |
| `.orca/review-prompt.md` | no | Generated per review. |
| `.orca/inbox/*.md` | no (folder tracked via `.gitkeep`) | Local fix queue. |
| `.orca/handoff/README.md` | yes | The cross-tab handoff protocol. |
| `.orca/handoff/{to-antigravity,to-opencode,to-zcode,archive}/.gitkeep` | yes | Queue directories survive a clone. |
| `.orca/handoff/to-*/*.md`, `.orca/handoff/archive/*.md` | no | Runtime tasks, machine-specific. |
| `.env` | no | Credentials. Only `.env.example` is tracked. |
| `campaigns/**` | yes | Real launch copy, no fabricated metrics. |

## 8. Continuous review loop

Review is not a release-only event. Run this loop weekly (the Orca automation "Weekly review" does
it) and before every release. Record every lesson in `docs/learning-log.md`; a lesson that changes
nothing is not a lesson.

1. **Install parity.** `pnpm install --frozen-lockfile --force`, then the full
   typecheck/test/build. A clean install catches CI-only failures that an existing `node_modules`
   hides.
2. **CI, not local.** `gh run list` — the latest `main` run must be green.
3. **Publish state.** Compare `package.json` with `npm view transcreate-mcp-server version`; check
   for staged versions waiting on the owner's 2FA.
4. **Own copy.** Re-audit every file in `campaigns/` with the current rules; nothing below 90.
5. **Demo freshness.** `node scripts/demo-audit.mjs` must match `docs/demo.gif`; re-record with
   `vhs docs/demo.tape` when the CLI, install line, or scores change.
6. **Feedback to rules.** Turn every real bug, complaint, or "this sounds translated" example into
   a rule plus a test. Prefer deterministic checks over model instructions.
7. **Docs truth.** `README.md` / `README_ZH.md` / `RELEASE_NOTES.md` may not claim more than the
   shipped version. Update the learning log with what changed.

Quota guard: if `.orca/quota-state.json` says OpenCode Go is above 80% (5h) or 85% (30d), run the
review as a read-only static pass and defer code changes to the next window.

## 9. Cross-tab handoff bus

Orca runs several agent tabs on this one worktree: **OpenCode Chat**, **Antigravity Chat** (Gemini 4
Hydrogen and Claude/GPT), **ZCode**, **DeepSeek Harness**, **Cursor**, **Codex**. They do not share a
context window, so work moves between them as files. The bus is **local files only**: no daemon, no
socket, no network call. An agent reads a directory, writes a file, and renames it.

Full protocol: [`.orca/handoff/README.md`](./handoff/README.md).

```
.orca/handoff/
├── README.md          tracked — protocol
├── to-antigravity/    copywriting, architecture/security review
├── to-opencode/       coding, tests, CI, Git/PR, audit, publishing
├── to-zcode/          burst compute only
└── archive/           verified and finished tasks (audit trail)
```

Runtime task files are git-ignored (`.gitignore`: `.orca/handoff/to-*/*.md`,
`.orca/handoff/archive/*.md`); the directories, their `.gitkeep`, and the README are tracked.

### 9.1 First action rule

Every agent tab — on **any** incoming message and on every scheduled inspection — first scans the
queue addressed to its agent/model, claims the oldest `pending` task, and processes it **before**
anything else. OpenCode reads `to-opencode/`, Antigravity reads `to-antigravity/`, ZCode reads
`to-zcode/`. A task is not "background work"; it outranks the message that woke the tab.

### 9.2 Task file and lifecycle

Filename `<UTC yyyymmddThhmmss>-<short-id>.md`; Markdown with YAML frontmatter containing exactly
`id`, `from_agent`, `target_agent`, `preferred_model`, `task_type`, `context_files`, `output_path`,
`status`, plus optional `priority`, `created_at`, `claimed_by`, `claimed_at`, `completed_at`,
`notes`. Body sections: `## Goal`, `## Context`, `## Acceptance`, `## Output`.

1. Sender writes the task into the target queue with `status: pending`.
2. Receiver claims the oldest pending task **atomically**: write the updated content to
   `.<name>.claim.tmp` in the same directory, then `rename(2)` it over the original path. Rename is
   atomic, so two tabs racing produce exactly one winner; the loser moves to the next file. Never
   rewrite the task in place.
3. Receiver writes the deliverable to `output_path`, sets `status: completed` and `completed_at`,
   and moves the file to `to-opencode/`.
4. OpenCode verifies the deliverable (copy must clear `audit_social_post` at score >= 85 with
   `pass: true`), then moves the task to `archive/`. A failed check reopens it as `status: blocked`
   with the failing criterion in `notes` and returns it to the worker's queue.

`status` is one of `pending | claimed | completed | blocked`. A blocked task stays visible; silently
dropping work is not allowed.

### 9.3 Division of labour

| Agent | Owns |
| --- | --- |
| OpenCode | coding, tests, CI, Git/PR, `audit_social_post`, publishing, archiving verified tasks |
| Antigravity | outbound copy on **Gemini 4 Hydrogen** (`gemini-4-hydrogen`); architecture and security review on **Claude/GPT** |
| ZCode | burst compute backup only |
| Codex | avoid while its 5h window is exhausted |

`preferred_model` values: `Gemini 4 Hydrogen` (copy), `Claude/GPT` (architecture/security review),
`opencode-go` (coding), `zcode-max` (burst), `local-static-fallback` (zero-cost static pass). `Gemini 4
Hydrogen` is the owner's label for the Antigravity Chat tab model, whose exact id is
`gemini-4-hydrogen` (call target `antigravity/gemini-4-hydrogen`). The handoff file records the label,
not a secret or a provider token; the receiver resolves it to the concrete id, and never substitutes
`opencode-go/gemini-4-argon` unless Antigravity Gemini is at or above its 70% guard.

### 9.4 Quota-aware dispatch

Snapshot 2026-12-11, for orientation only. Read the live values from the owner's dashboards or
`.orca/quota-state.json` (git-ignored, `pnpm quota:update`, 24h freshness) before dispatching. The
table is a snapshot, not a promise.

| Pool | Snapshot | Dispatch rule |
| --- | --- | --- |
| Codex | 5h 100% | Avoid while exhausted. |
| OpenCode | 12% 5h / 24% weekly | Routine builds, coding, Git, CI. |
| Antigravity Gemini | 5h 0% | Copy, transcreation, replies. |
| Antigravity Claude/GPT | 5h 0% | High-value review that blocks a merge. |
| ZCode Max | — | Burst only while OpenCode 5h > 85%, ZCode weekly < 75% and 5h < 60%. |

Hard thresholds and fallbacks stay in §1 and `.orca/routing.json`; the bus never hardcodes a key.

### 9.5 Headless CLI shortcut

Before queuing, check `command -v claude codex gemini`. If a suitable non-interactive CLI exists
(`claude -p "<prompt>"`, `codex exec "<prompt>"`, `gemini -p "<prompt>"`) and its quota is healthy,
the sender may call it directly, record the result, and archive the task as `completed`. Otherwise
use the queue. On a machine with none installed, every handoff goes through the queue — a normal
state, not an error.

### 9.6 Inspecting the bus

```sh
pnpm handoff:status          # per-queue counts, oldest pending age, ids/models/status
pnpm handoff:status --json
```

Exit code `1` only when a task file is malformed (bad frontmatter, missing required field, unknown
`status`/`task_type`, `target_agent` that does not match its queue). Empty queues exit `0`, so the
command is CI-safe. The script also prints which headless CLIs are on `PATH` without executing them.

## 10. Execution architecture (one lane, one window)

The full roster is `.orca/agents/LANES.md`. The rules that keep the machine quiet:

1. **Reuse before spawning.** Check `orca bot work list` and `orca worktree ps`; if a lane already
   owns the work, send to it. `worker-start` is for isolation or a genuinely free parallel slot, not
   for every task.
2. **Batch, do not multiply.** A handoff lane processes every pending task in one session and loops
   until its queue is empty. Never start one worker per task card.
3. **One window per batch.** Close finished automation terminals and release settled workers; the
   scheduled dispatch only opens a window when a queue is non-empty.
4. **Route by task.** Routine work to OpenCode Go; copy to Antigravity Gemini 4 Hydrogen; architecture
   and security to Antigravity Claude/GPT; bulk code, large test generation and long-context work to
   ZCode GLM-5.4 max while its weekly window is below 75% and 5h below 60%.
5. **State lives in files.** Handoff cards, items, commits and `docs/learning-log.md` are the durable
   context; no chat is the source of truth.
