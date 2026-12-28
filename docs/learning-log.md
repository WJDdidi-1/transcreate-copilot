# Learning log

Dated lessons from real runs. Newest first. This is the project's memory, separate from any
individual agent's memory. Every entry should change a rule, a test, or a checklist item.

## 2026-12-28 — weekly self-review

**The loop ran in full; quota was below guard.** `.orca/quota-state.json` reported OpenCode Go at 50%
5h / 50% weekly / 50% d30, so all seven review steps ran with edits allowed.

**Install parity and CI were green.** `pnpm install --frozen-lockfile --force` reinstalled all 205
packages cleanly. `pnpm -r typecheck && pnpm -r test && pnpm -r build` passed: **332 tests** (core
123, MCP server 82, quota router 46, growth agent 81) and `node scripts/docs-truth.mjs` confirmed
the README counts. The latest `main` push run is `50718573478` (`CI`, `release: v0.2.4`), conclusion
`success`.

**Publish state matched the repo, with nothing waiting on the owner.** Root and all five package
manifests are `0.2.4`; `npm view transcreate-mcp-server version` is `0.2.4` and `dist-tags` is
`{"latest":"0.2.4"}`. Tag `v0.2.4` and the GitHub release exist (`2026-12-21T03:08:54Z`). npm
11.12.1 has no `npm stage` command; `npm view versions` lists only the historical `0.0.0-stage`
placeholder plus `0.2.2`, `0.2.3`, `0.2.4`, so no newer staged version was detected.

**All 19 campaign files cleared 90 against the local MCP server.** Audited over stdio with the built
`packages/mcp-server/dist/bin.js`, mapped as before (Show HN → `hackernews`, Dev.to → `devto`,
Reddit/V2EX → `reddit`, X/Bluesky/小红书 → `x`, campaign READMEs → `reddit`). v0.1: README 100,
devto-article 96, reddit-opensource 100, reddit-sideproject 100, v2ex 95, x-thread 100, xiaohongshu
100. v0.2: README 100, bluesky-attribution-post 100, bluesky-handoff-post 100, bluesky-thread-v2
100, bluesky-v024-post 100, devto-article 96, reddit-opensource 99, reddit-sideproject 99, show-hn
100, v2ex 100, x-thread 100, xiaohongshu 100. No rewrites were needed (before = after for every
file). `bluesky-v024-post.md` was an untracked handoff deliverable from 2026-12-23 (b5ky04) and is
now committed; it carries one non-blocking warning (`platform.link-density`, 2.6 per 100 words vs
the X guideline of 2) and still scores 100/pass. Lesson: a 100/100 with a warning is not the same as
a clean audit — report warnings alongside scores, and commit handoff deliverables or a clean clone
loses them. `node scripts/deai-scan.mjs campaigns` also passes (19 files, 2 quoted examples exempt).

**Demo freshness was proven from the GIF, not from its date.** `node scripts/demo-audit.mjs` prints
`17/100 FAIL` (three critical `ai-cliche` plus `platform.link-density`), `100/100 PASS`, and the
install line `npx -y transcreate-mcp-server`. Extracting the last GIF frame confirms it shows the
same scores, rule ids, messages, and command. `docs/demo.gif` is 52,884 bytes (< 2 MB, mtime
2026-12-11), so no re-record was needed despite code commits since then (output did not change).

**No new real feedback arrived this week; no rule was invented.** The only `.orca/inbox/` item and
GitHub issue is the 2026-12-19 Bluesky attribution request, already shipped in `5524ec3` (PR #2,
closed) and covered by `packages/mcp-server/tests/attribution.test.ts`. The latest lesson —
quoted/inline-code/blockquote translationese is informational — remains locked by
`packages/mcp-server/tests/audit.test.ts` (quoted, mixed, and every unquoted rule cases). Full suite
re-run: 332 passing.

**The launch checklist lagged the shipped version.** Both README checklists still stopped at
`v0.2.3` even though `v0.2.4` is tagged, published, and released. Added the checked `v0.2.4` line to
`README.md` and `README_ZH.md`. Lesson: the weekly review must reconcile tags/releases/npm with the
checklist, not just test counts; a shipped release should tick its own line in the same release
commit.

**Docs truth:** `README.md` / `README_ZH.md` updated with the `v0.2.4` release checklist item;
`RELEASE_NOTES.md` already describes the shipped `0.2.4` changes and needed no edit. No code or
rules changed this round; `pnpm -r typecheck/test/build`, `docs-truth`, `deai-scan`, and
`handoff:status` stayed green.

## 2026-12-21 — weekly self-review

**An exemption applied to one rule family leaks everywhere else.** The 2026-12-14 review taught the
cliché scan to ignore quoted, inline-code, and blockquote examples, but `translationese.*` rules in
`audit_social_post` still matched inside quotes. A real Dev.to-style explainer that *described* the
bad patterns (`"not only ... but also"`, `firstly`, `"we sincerely hope"`) scored 53/100 and failed
on seven warnings. Lesson: when a rule family shares a concept (the illustrative span), apply it to
every family in the same loop, and add a mixed quoted/unquoted test so the exemption cannot swallow
real usage. `packages/mcp-server/tests/audit.test.ts` now covers quoted/backtick/blockquote
translationese (all `info`, `quoted: true`, `pass: true`), mixed copy, and every unquoted rule still
warning.

**Campaign copy stayed above 90 this week.** All 18 files under `campaigns/` were audited with the
built MCP server: v0.1 launch 95–100 (devto-article 96, v2ex 95, rest 100) and v0.2 launch 96–100
(devto-article 96, reddit-opensource 99, reddit-sideproject 99, rest 100). No rewrite was needed.
Lesson: a weekly gate with no failing file is still evidence only when the per-file scores are
recorded; keep the platform mapping explicit for channels outside the five first-class platforms
(V2EX/Bluesky mapped to `reddit`/`x`, 小红书 to `x`).

**Demo was stale by code commits, not by behavior.** `docs/demo.gif` (2026-12-11, 52,884 bytes)
predates two code commits in `packages/mcp-server/core` (`7a775e7` moved the illustrative-span helper,
`5524ec3` added per-rule attribution), but the demo script prints only score, severity, rule id, and
the first line of the message; neither commit changed scoring or output for the two demo drafts.
Extracting the last GIF frame confirms it shows `17/100 FAIL`, `100/100 PASS`, and the install line
`npx -y transcreate-mcp-server`, matching `node scripts/demo-audit.mjs` today. Lesson: check which
code changed since the gif before re-recording; if the demo output is unchanged, record the exact
output and size as evidence.

## 2026-12-19 — rule attribution from a Bluesky reply

**A deterministic rule still needs a citation.** A Bluesky reply noted that stable rule ids and
pinned releases help reproducibility, but without a source URL and date/version per rule a reviewer
cannot tell a platform requirement from a house-style choice. `audit_social_post` now attaches
`attribution` (`kind`, `sourceTitle`, `sourceUrl`, `checkedAt`, `ruleVersion`) to every issue, the
result carries `rulebook`, and playbook `ruleConstraints` reuse the same registry in
`packages/mcp-server/src/data/rule-attribution.ts`. Lesson: be explicit about which rules are
policy (cite the platform page) and which are our editorial thresholds (cite `docs/rulebook.md`);
lock the registry with a test that fails when an emitted rule id has no entry or the rule version
drifts from `package.json`.

## 2026-12-14 — weekly review: a number in prose is a claim nobody checks

**Stale numbers are silent failures.** `README.md` and `README_ZH.md` said "305 tests" long after the
suite reached 315; nothing failed, because no gate reads prose. Lesson: for every number a reader
would trust, add a check that recomputes it. `scripts/docs-truth.mjs` runs each package's vitest JSON
reporter, sums `numTotalTests`, and fails CI on a mismatch — the drift is now impossible to merge.

**A gate CI does not run rots.** `.orca/WORKFLOW.md` §3 step 3 lists `node scripts/deai-scan.mjs
campaigns` as part of the static gate, but CI never ran it, and it had been failing on `main` for
days on `campaigns/v0.2-launch/devto-article.md` — phrases the article quotes as examples
("thrilled to announce"). The scan was stricter than the linter it claims to mirror. Lesson: a
documented check belongs in CI the same day it is written, and a scanner and the linter must share
one exemption implementation, not two opinions. `findIllustrativeRanges` now lives in
`@transcreate/core` and both call it.

**Tick the checklist in the same commit that does the work.** The launch checklist still showed the
`v0.2.3` tag, the npm publish, and the demo recording as open days after they were done. A checklist
that lags reality is worse than none: it hides what is actually left. Lesson: a release step is
"done" only when its own line is edited in the same commit.

**A separate job beats a matrix when branch protection names the check.** Adding Node 24 as a matrix
entry renames the job to `Typecheck, test, build (24)`, which no longer matches the required check, so
every PR would block. Lesson: keep the protected job name byte-identical and add the new coverage as
another job.

**Prove demo freshness by history, not by watching the GIF.** `docs/demo.gif` did not need a
re-record, and the cheap proof is `git log --since=<gif mtime> -- packages/core packages/mcp-server`
being empty: the code that generates the shown output has not changed. Lesson: compare the artifact's
mtime with the log of the packages behind it before spending a recording.

**Staged versions cannot be enumerated with this npm.** `npm --version` 11.12.1 has no `npm stage`
command, and `npm view <pkg> versions` shows the public `0.0.0-stage` placeholder, not a release
waiting on approval. Lesson: report "no pending staged version detected by the available CLI" instead
of claiming the staging area is empty.

## 2026-12-11 — cross-tab handoff bus

**Chat tabs are separate contexts, not separate processes.** Orca keeps several agents on one
worktree, but nothing they type reaches another tab. A shared file with a deterministic name and
frontmatter is the only handoff both sides can trust after a restart. Lesson: put the protocol in
the repo (`.orca/handoff/README.md`), not in a prompt that each tab would have to remember.

**Atomic claim needs a rename, not a write.** Editing the task file in place lets two tabs both see
`pending` and both claim it. Writing `.<name>.claim.tmp` in the same directory and renaming over the
original is the smallest primitive that gives one winner, and it costs no lock file. Lesson: keep the
temp file in the same directory, otherwise the rename is not atomic across filesystems.

**Frontmatter parsers should reject, not guess.** A scalar `context_files: path.md` looks harmless
but breaks a receiver that iterates the field. The status script reports it as malformed and exits
non-zero, so the sender fixes the file instead of the receiver silently handling one path. Lesson:
validate the container type, and keep "malformed" separate from "warning".

**A filename timestamp is not a created_at.** The first version packed `YYYY` as two digits and
reported a four-hour-old task as 2191 days old. Lesson: parse the documented format exactly
(`YYYYMMDDThhmmss`), and fall back to `created_at` before mtime.

## 2026-12-11 — drafting route and new connectors

**A requested model name is not a model id — and one provider's model list is not the machine.**
The task asked for "Gemini Hydrogen". `tools.opencode.models` only lists the OpenCode provider, and
it showed just `opencode-go/gemini-4-argon`, so the earlier entry here concluded that Hydrogen did not
exist and routed drafting to Argon. That was wrong: Orca's **Antigravity Chat** tab exposes
`model=gemini-4-hydrogen` (confirmed by `orca orchestration worker-start --agent antigravity`, which
reports `model=gemini-4-hydrogen effort=medium`). The model list was misleading because it describes
one provider, not the set of tabs in the IDE. Corrected route: `post_drafting` targets
`antigravity/gemini-4-hydrogen`; `opencode-go/gemini-4-argon` is only the fallback at or above the
70% Antigravity Gemini guard. Lesson: verify a model by asking the runtime that will execute it (the
tab, via `worker-start --agent …`), not by listing a single provider's catalogue — and when a
correction lands, amend the old lesson instead of deleting it, so the next agent does not repeat the
reasoning that produced the error. The label stays the owner's ("Gemini 4 Hydrogen"); the machine id
is `gemini-4-hydrogen`.

**The audit gate and the linter's own pass score are different numbers.** `audit_social_post`
passes at 60 with no critical issue, but growth handoff is stricter: score >= 85 and `pass: true`.
Conflating the two silently ships mediocre copy. Lesson: name the gate by its consumer
(`draftingGate` in `.orca/routing.json`), not as "the audit".

**AT Protocol `seenAt` is a response field, not a server query parameter.** Sending it to
`listNotifications` errors. The connector reads the response and filters locally, then advances
state with `updateSeen`. Lesson: check the current lexicon before trusting an older tutorial.

**A session JWT expires mid-run.** `createRecord` can return 401 even after a successful
`createSession`. Refresh once, retry once, then surface the typed error. Lesson: cache sessions but
always test the 401 path with a mocked 401 between calls.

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
