# TransCreate Copilot — Claude Code notes

Read `AGENTS.md` for the project map and `.orca/WORKFLOW.md` for the operating loop.

Short version: the bot runs the whole loop (code, tests, CI, docs, demo, commits, PRs, merges) and
asks the owner only for external 2FA approvals, public posting risk control, or a genuine product
decision. Definition of done is `pnpm -r typecheck && pnpm -r test && pnpm -r build` green, CI green,
bilingual docs updated, and `docs/demo.gif` current when the CLI or install flow changes.
