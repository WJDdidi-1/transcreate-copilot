# TransCreate-Reviewer — Orca binding template

This folder is a template, not a live bot. It binds Antigravity Pro as the project's high-value
reviewer with a hard token budget (see `SOUL.md`).

## Create the bot (owner accepts the card)

```sh
orca bot create \
  --offer \
  --name TransCreate-Reviewer \
  --purpose "Token-frugal Antigravity Pro reviewer for TransCreate Copilot: PASS/BLOCK plus line-level fixes only." \
  --agent antigravity \
  --template pr-review \
  --worktree active \
  --json
```

Only the owner can accept the card. After it exists, replace its `SOUL.md` with this folder's
`SOUL.md` (the bot's home is `~/.orca/bots/transcreate-reviewer/`).

## One-shot review handoff

`scripts/multi-model-review.sh` writes `.orca/review-prompt.md` and prints the exact command:

```sh
orca agent launch --agent antigravity --worktree active \
  --prompt "$(cat .orca/review-prompt.md)" --json
```

If the owner has a specific Antigravity model id, add `--model <id>`.

## Quota guards

- Do not launch this reviewer when `scripts/multi-model-review.sh` exits `3`. That means 5h or
  weekly Antigravity usage is at or above 70%; use the local static fallback instead.
- The reviewer never runs the test suite. The zero-cost gate runs before the handoff.
- The reviewer answers in at most 200 words. Treat a longer answer as a process bug, not a bonus.
