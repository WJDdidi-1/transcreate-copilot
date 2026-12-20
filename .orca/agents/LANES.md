# Agent lanes and model routing

One lane per agent, one window per batch. The goal is to stop opening a new window for every task
and to keep context in a place that survives between tasks.

## Lanes

| Lane | Agent / model | Use for | Do not use for |
| --- | --- | --- | --- |
| OpenCode (Home) | `opencode` | orchestration, routine code, tests, CI, Git/PR, `audit_social_post`, publishing, scheduled checks | long copywriting |
| Antigravity · Gemini | `gemini-4-hydrogen` | outbound copy, cross-cultural transcreation, article drafts, reply drafts | bulk refactors |
| Antigravity · Claude/GPT | `claude` / `gpt` in Antigravity | architecture review, security review, hard bugs after two failed fixes | routine edits |
| ZCode | `zcode` (GLM-5.4 max by default) | bulk refactors, large test generation, long-context code work, data processing, burst compute | copy or public replies |
| Codex | `codex` | avoid while its 5h window is at 100% | anything routine |

## Reuse rules

1. **Check before spawning.** `orca bot work list` and `orca worktree ps` first. If a live worker or
   persistent tab already owns the work, send to it instead of starting another.
2. **Never one worker per task.** Batch every pending handoff task for a lane into one session; the
   agent loops until its queue is empty.
3. **`worker-start` is the exception.** Use it only when no lane is available, when the task needs
   an isolated branch/worktree, or when the lane is busy and parallel work is genuinely required.
4. **One window per batch.** After a batch, do not keep duplicate terminals. Close finished
   automation terminals and release settled workers.
5. **Durable context lives in files.** `.orca/handoff/` task cards, `docs/learning-log.md`, items and
   commits carry the state; no single chat is the source of truth.

## Scheduled routines

| Time | Routine | Agent |
| --- | --- | --- |
| Daily 09:30 | Daily growth poll | OpenCode bot |
| Daily 09:45 | Handoff dispatch (starts at most one worker per non-empty queue) | OpenCode bot |
| Monday 10:00 | Weekly review (feedback -> rules/tests) | OpenCode bot |
| Monday 11:00 | Release train (bump, tag, npm publish, GitHub release) | OpenCode bot |

## Routing shortcuts

- Copy or reply → Antigravity Gemini 4 Hydrogen, then `audit_social_post` >= 85.
- Architecture/security → Antigravity Claude/GPT; skip when its 5h or weekly is >= 70%.
- Bulk code or many tests → ZCode GLM-5.4 max, while weekly < 75% and 5h < 60%.
- Everything routine → OpenCode Go while 5h < 80% and 30d < 85%.
