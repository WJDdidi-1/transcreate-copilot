# TransCreate Copilot — agent instructions

This repository is a cross-cultural transcreation Skill and a deterministic stdio MCP server
(`transcreate-mcp-server`). The host agent supplies the model; this project supplies the rules.

## Autonomy contract

All work is executed end-to-end by the bot: features, bug fixes, dependencies, CI, tests, demo
re-recording, docs, release notes, commits, pushes, PRs, and merges. Do not stop mid-way to ask for
confirmation.

Interrupt the owner only for:

- external account approval that needs their 2FA or identity (npm staged-publish approval,
  marketplace review);
- public posting under their name where platform risk control applies;
- a genuine product decision that cannot be inferred from the repo or earlier instructions.

When the loop is green, send a short review checklist: what changed, what was verified, links, and
only the items that truly need them. See `.orca/WORKFLOW.md` for the full operating loop.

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
```

Never commit secrets, `.env`, build output, or `node_modules`.
