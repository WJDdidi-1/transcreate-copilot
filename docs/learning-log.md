# Learning log

Dated lessons from real runs. Newest first. This is the project's memory, separate from any
individual agent's memory. Every entry should change a rule, a test, or a checklist item.

## 2026-12-11 — v0.2.3 self-review

**A green local suite can hide a red CI.** `pnpm -r test` passed for days while GitHub Actions
failed on every push since v0.2.1: pnpm 11 reads `allowBuilds`, not the pnpm 10
`onlyBuiltDependencies` list. Local `node_modules` already existed, so the install error never
appeared. Lesson: run `pnpm install --frozen-lockfile --force` before claiming install parity, and
read the CI conclusion, not just the local test output.

**A tool schema is part of the API.** `manage_creator_persona` worked when called with arguments,
but advertised `properties: {}` because a zod discriminated union was passed where the MCP SDK
expects JSON Schema. Clients could not discover the parameters. Lesson: test `tools/list`, not only
`tools/call`.

**Negation is a first-class linter case.** "No signup wall, no waitlist" was scored 45/100 critical.
A rule that cannot read negation punishes the exact behavior it wants. Lesson: every keyword rule
needs a negation-window test and a "real gate still fails" counter-test.

**npm staged publishing is a human checkpoint by design.** Publishing from the bot account stages
the version and creates a `0.0.0-stage` placeholder until the owner approves with 2FA. The `@transcreate`
scope did not exist, and npm orgs cannot be created from the CLI, so the package ships unscoped as
`transcreate-mcp-server`. Lesson: check scope existence before naming a package; plan one owner
approval per release.

**Demos rot.** The first recording typed a `#` comment and zsh executed it. The second showed a
stale install line. Lesson: `docs/demo.tape` is part of the release checklist and must be re-recorded
whenever the CLI, install flow, or score output changes.

## Review checklist (run weekly and before every release)

1. `pnpm install --frozen-lockfile --force`, then `pnpm -r typecheck && pnpm -r test && pnpm -r build`.
2. `gh run list` — the latest `main` run must be green, not just locally.
3. `npm view transcreate-mcp-server version` vs `package.json`; check for staged versions awaiting
   the owner.
4. Re-audit `campaigns/` with the current rules; every platform must stay at or above 90.
5. `node scripts/demo-audit.mjs` and compare with `docs/demo.gif`; re-record if behavior changed.
6. Review open issues/PRs and recent feedback; turn every real complaint into a rule plus a test.
7. Sync `README.md` / `README_ZH.md` / `RELEASE_NOTES.md`; no claim may outrun the shipped version.
8. Append what changed to this log.

## Rule-improvement backlog

- Negation-aware matching for every keyword rule, not only the Show HN signup wall.
- First-class V2EX and 小红书 rules if their campaigns produce feedback.
- Coverage report in CI and an npm-tarball smoke job.
- More HN title patterns from real `Show HN:` examples (without copying anyone's post).
