# @transcreate/growth-agent

Launch copy and feedback loops for TransCreate Copilot. It is deliberately boring about
credentials: everything reads from the environment, `DRY_RUN=true` is the default, and no
connector writes anything unless both `DRY_RUN=false` and (for replies) `AUTO_REPLY=true`.

## What it does

1. **Campaign generation** — writes real launch files for X, r/SideProject, r/OpenSource, Dev.to,
   V2EX, and 小红书 into `campaigns/v0.1-launch/`. No invented metrics, users, or testimonials.
2. **Feedback polling** — reads X mentions, Reddit comments, Dev.to comments, GitHub issues, and
   GitHub Discussions.
3. **Local-first classification** — bug, feature request, "translation feels off", praise, spam,
   question. Ambiguous items may escalate to OpenCode Go at `T1_ROUTINE`, and only while the quota
   router still allows that pool.
4. **Safe side effects** — actionable reports append to the core regression fixture and write a
   token-frugal fix task into `.orca/inbox/`. A GitHub issue labelled `[Auto-Feedback]` and a reply
   are created only when not in dry run.

## Commands

```sh
pnpm growth:campaign     # regenerate campaigns/v0.1-launch/
pnpm growth:poll         # poll + classify + draft; writes local fixtures/tasks
```

Both build `@transcreate/core`, `@transcreate/quota-router`, and this package first.

Set `DRY_RUN=false` to enable external writes, and `AUTO_REPLY=true` to send drafted replies.
Read the drafts in the poll output before enabling either.

## Connectors

| Platform | Post | Poll | Reply | Credentials |
| --- | --- | --- | --- | --- |
| X / Twitter | `postTweet`, `postThread` | mentions | reply tweet | `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET`, optional `X_BEARER_TOKEN`, `X_USER_ID` |
| Reddit | `submitRedditPost` | subreddit comments | comment reply | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME`, `REDDIT_PASSWORD`, `REDDIT_USER_AGENT`, `REDDIT_SUBREDDIT` |
| Dev.to | `publishDevtoArticle` | article comments | article comment | `DEVTO_API_KEY`, `DEVTO_ARTICLE_ID` |
| GitHub | `createGithubIssue` | issues + discussions | issue comment | `GITHUB_TOKEN`, `GITHUB_REPO` |

Every connector returns a typed `ConnectorResult<T>`: `{ ok: true, dryRun, data }` or
`{ ok: false, dryRun, error }` with `MISSING_CREDENTIALS`, `NOT_CONFIGURED`, `INVALID_INPUT`,
`HTTP_ERROR`, `NETWORK_ERROR`, or `RATE_LIMITED`. Nothing throws for a network or auth failure.

Polling is read-only and runs even in dry-run. Dry-run only suppresses posts, replies, and GitHub
issue creation.

## Feedback side effects

| Intent | Regression fixture | `.orca/inbox` task | GitHub issue | Auto-reply |
| --- | --- | --- | --- | --- |
| `bug_report` | yes | yes | yes (not dry-run) | yes (if `AUTO_REPLY`) |
| `feature_request` | yes | yes | yes (not dry-run) | yes (if `AUTO_REPLY`) |
| `translation_feels_off` | yes | yes | yes (not dry-run) | yes (if `AUTO_REPLY`) |
| `praise` / `question` | no | no | no | yes (if `AUTO_REPLY`) |
| `spam` | no | no | no | never |
| `other` | no | no | no | yes (if `AUTO_REPLY`) |

The regression fixture is `packages/core/tests/fixtures/feedback-regressions.json`. Cases are
deduplicated by `platform:id`.

## Design notes

- Local classification always runs first and costs nothing.
- The LLM escalation point is injectable. The default quota check is
  `route("T1_ROUTINE").decision === "opencode-go"`; if the router says ZCode or local fallback, the
  local classification is returned with a note.
- The X connector implements OAuth 1.0a HMAC-SHA1 signing with `node:crypto`; there is no runtime
  dependency for it.
- `@transcreate/core` remains browser-safe. This package is Node-only.

## Known limitations

- X mention polling needs `X_USER_ID`; the connector does not look it up.
- GitHub Discussion replies are not implemented in v0.1. Discussion feedback is read and can
  produce a local task/issue, but the reply is manual.
- Dev.to comment replies use the documented `/api/comments` shape; verify against a test article
  before enabling `AUTO_REPLY`.
- The posting paths have not been run against live accounts in this repository's CI. Dry run is the
  default for that reason.
