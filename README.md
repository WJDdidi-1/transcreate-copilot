# TransCreate Copilot

[![npm version](https://img.shields.io/npm/v/transcreate-mcp-server.svg)](https://www.npmjs.com/package/transcreate-mcp-server)
[![CI](https://github.com/WJDdidi-1/transcreate-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/WJDdidi-1/transcreate-copilot/actions/workflows/ci.yml)

**Cross-cultural transcreation + community-landmine avoidance — a Skill and a stdio MCP server for
indie developers and creators. No external LLM API, no key, no server.**

A Chinese draft that is fine on 小红书 can be a downvote magnet on Reddit and an instant flag on
Hacker News. TransCreate turns the intent into the register a long-time member of the target
community would actually write — and audits the result against deterministic rules before you hit
submit.

The host agent supplies the model. This repository supplies the cross-cultural rules, the
community playbooks, the slang decoder, and the audit loop.

English | [简体中文](./README_ZH.md)

![TransCreate Copilot terminal demo: a press-release draft scores 17/100, a plain rewrite scores 100/100, then the one-line npx command](docs/demo.gif)

## The first screen: same draft, three outcomes

### Reddit (r/SideProject)

**Chinese draft**

> 我们非常激动地宣布，经过团队不懈努力，我们的 AI 效率工具终于上线了！它可以无缝集成到你的工作流中，助你提升 10 倍生产力。点击链接了解更多。

**Ordinary translation — steps on landmines**

> We are thrilled to announce that after our team's unremitting efforts, our AI productivity tool
> is finally launched! It can seamlessly integrate into your workflow, helping you improve your
> productivity by 10x. Click the link to learn more.

What goes wrong: `thrilled to announce`, `seamlessly`, `10x`, and "click the link" are
marketing/AI clichés; the post never says who built it; there is no concrete problem, no failure,
and no reason to trust the author. The audit returns multiple **critical** issues and `pass: false`.

**TransCreate native version**

> I kept losing about an hour a day to a stupid part of my job: turning messy meeting notes into
> tickets. So I built a small tool that does that one thing. It's live today.
>
> It's free while I figure out whether this is a me problem or a real one. Happy to share what
> didn't work — the first version tried to summarize everything and was useless.
>
> Curious how other people handle the notes-to-tickets gap.

Why it works: a concrete personal problem replaces the announcement, `10x` and `seamless`
disappear, "I built" discloses affiliation, and a real question replaces the CTA. The failure
detail is the trust signal. Audit: `100/100, pass`.

### Hacker News (Show HN)

**Chinese draft**

> 我们做了一个帮助独立开发者检查发帖质量的工具，希望上 Hacker News 首页。请大家多多支持，点击链接加入等待列表！

**Ordinary translation — steps on landmines**

> We are excited to launch our revolutionary AI-powered tool on Hacker News! It helps indie
> developers check their posts. Please upvote us and join the waitlist. Click the link to try it!

What goes wrong: it asks for upvotes, gates the product behind a waitlist, uses `revolutionary` and
`AI-powered` as the only description, and never uses the `Show HN:` format. HN treats this as an ad;
the audit flags `hackernews.signup-wall` and `platform.upvote-ask` as **critical**.

**TransCreate native version**

> Show HN: TransCreate – a deterministic linter for launch copy
>
> I got tired of watching good projects die on a bad first paragraph, so I wrote a rules engine
> that checks a draft for translationese and community-specific hard-sell patterns. It runs
> locally, needs no API key, and returns a score plus the exact lines to fix.
>
> The limitation: the rules are opinionated and English-centric. A native speaker can still find a
> phrasing the linter misses.
>
> Source and a CLI/MCP build are in the repo. Happy to explain the rule design or take a
> counterexample.

Why it works: a literal title, a working link, one concrete limitation, no upvote ask, no
waitlist, and no marketing adjectives. Audit: `pass: true`.

## What is in this repository

There are two core products. Everything else either supports them or is historical material.

| Deliverable | Path | What it does |
| --- | --- | --- |
| **MCP server (core product)** | `packages/mcp-server` (`transcreate-mcp-server`) | Four deterministic stdio tools: `audit_social_post`, `get_platform_playbook`, `decode_thread_vibe`, `manage_creator_persona`. QA, playbooks, vibe decode, and persona, with no external LLM API. Runs from npx or a local build. |
| **Agent Skill (core product)** | `packages/skill/transcreate-social` | `SKILL.md` + per-platform references. The two-pass writing workflow: generate → audit → fix → re-audit. |
| Rules engine (shared library) | `packages/core` (`@transcreate/core`) | Platform rules as data for Reddit, X, Hacker News, Product Hunt, and Dev.to; shared anti-AI blacklist; transcreation/vibe-check/rewrite prompts; strict-JSON validation. Pure TypeScript + zod. Bundled into the published MCP server. |
| Optional internal automation | `packages/quota-router` (`@transcreate/quota-router`) | Quota-aware routing across model providers. Maintainer tooling only; not needed for normal use. |
| Optional internal automation | `packages/growth-agent` (`@transcreate/growth-agent`) | Campaign copy and a post/feedback loop. Maintainer tooling only; not needed for normal use. |
| Installer | `scripts/install-skill.sh` | Idempotent, safe symlinks into `~/.claude/skills` and `~/.config/opencode/skills`. |
| Historical archive | `archive/extension` | Archived Chrome MV3 extension. Kept for history; not in the workspace and not built or tested. |

`quota-router` and `growth-agent` are optional internal automation components. Installing either is
not required to use the MCP server or the skill; `pnpm -r build` still builds them so maintainer
scripts keep working.

Outbound drafting happens in Orca's Antigravity Chat tab on Gemini 4 Hydrogen, addressed as
`antigravity/gemini-4-hydrogen` (`model=gemini-4-hydrogen`), combined with the `transcreate-social`
Skill, `get_platform_playbook`, and `manage_creator_persona`. A draft must pass `audit_social_post`
with **score >= 85 and `pass: true`** before `growth-agent` may publish or reply. When the
Antigravity Gemini h5 or weekly window is at or above the 70% guard, drafting falls back to
`opencode-go/gemini-4-argon`, the only Gemini inside OpenCode; if Argon is also at or above 70% it
falls back to the local static rules. `pnpm quota:check` prints the live `post_drafting` route.
`pnpm growth:status` reports connector configuration and reachability without printing secrets.

## Quickstart

Requirements: Node.js 22.12+ and pnpm 11+ (pinned in `package.json`).

```sh
git clone https://github.com/WJDdidi-1/transcreate-copilot.git
cd transcreate-copilot
pnpm install
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

Install the skill into Claude Code and OpenCode:

```sh
./scripts/install-skill.sh
# or preview without writing:
./scripts/install-skill.sh --dry-run
```

The script creates `~/.claude/skills/transcreate-social` and
`~/.config/opencode/skills/transcreate-social` as symlinks back to this checkout. It is idempotent;
if a real directory is already there, it moves it to `transcreate-social.backup.<timestamp>` first.

## Run the MCP server

### Way A: npx one-liner (recommended)

The zero-config path. No clone, no build, no key. `npx -y transcreate-mcp-server` fetches the
published package from npm and starts the stdio server today.

**Claude Code**

```sh
claude mcp add transcreate -- npx -y transcreate-mcp-server
```

Or copy the `mcpServers` block from
[`examples/mcp/claude-code-npx.json`](./examples/mcp/claude-code-npx.json) into `.mcp.json`.

**OpenCode** (`~/.config/opencode/opencode.json`)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "transcreate": {
      "type": "local",
      "command": ["npx", "-y", "transcreate-mcp-server"],
      "enabled": true
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "npx",
      "args": ["-y", "transcreate-mcp-server"]
    }
  }
}
```

**Smithery**

The repository root ships a `smithery.yaml` that starts the published package, so Smithery needs no
clone or build. It declares a stdio server and an empty config schema:

```yaml
startCommand:
  type: stdio
  configSchema: { type: object, properties: {} }
  commandFunction: |-
    (config) => ({ command: 'npx', args: ['-y', 'transcreate-mcp-server'] })
```

### Way B: local source build

Use this while developing or when you prefer to run your own build. It runs the built `dist/bin.js`
directly.

```sh
pnpm install
pnpm --filter transcreate-mcp-server build
node packages/mcp-server/dist/bin.js   # speaks MCP over stdio
```

**Claude Code**

```sh
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

Or copy the `mcpServers` block from [`examples/mcp/claude-code.json`](./examples/mcp/claude-code.json)
into `.mcp.json`.

**OpenCode** (`~/.config/opencode/opencode.json`)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "transcreate": {
      "type": "local",
      "command": ["node", "/absolute/path/to/transcreate-copilot/packages/mcp-server/dist/bin.js"],
      "enabled": true
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "node",
      "args": ["/absolute/path/to/transcreate-copilot/packages/mcp-server/dist/bin.js"]
    }
  }
}
```

More in [`examples/mcp/README.md`](./examples/mcp/README.md).

## The two-pass loop

The Skill makes the audit mandatory:

```
load persona + playbook
        │
        ▼
   generate draft
        │
        ▼
 audit_social_post  ──► critical? ──► fix the sentence around a fact
        │                              │
        │ pass + score >= 80           │
        ▼                              └── re-audit
     deliver
```

- **Pass 1:** generate one to three genuinely different variants.
- **Pass 2:** call `audit_social_post` on the exact text. Fix every critical issue. Re-audit until
  `pass` is true and the score is 80+. Return the final audit summary and any residual warning.

`pass` is `false` whenever any **critical** issue exists, regardless of score. The score threshold
is 60: a draft with no critical issues but a score below 60 still fails. Critical issues cost 20
points, warnings 6, info 0. Two small adjustments follow: specificity (numbers, technical nouns, and
action verbs minus vague filler, −14…+6) and sentence variety (length spread and distinct openers,
−6…+4), clamped to 0–100. A clean but generic draft lands around 80–92; a dense, specific,
issue-free draft reaches 95–100. Clichés and translationese patterns inside double quotes, inline code, or Markdown blockquotes
are quoted examples: they are reported as `info` with `quoted: true` and cost no score.

## MCP tool contracts

All four tools are deterministic and local. The server calls no external model or API.

### 1. `audit_social_post`

Input:

```json
{ "text": "We are thrilled to announce our notes-to-tickets tool.", "platform": "reddit" }
```

Output shape:

```json
{
  "score": 84,
  "pass": false,
  "issues": [
    {
      "ruleId": "ai-cliche",
      "severity": "critical",
      "message": "AI/marketing cliché: “thrilled to announce”.",
      "excerpt": "We are thrilled to announce our notes-to-tickets tool.",
      "index": 7,
      "suggestion": "Delete the announcement. Open with the concrete problem, the result, or the thing you shipped.",
      "attribution": {
        "ruleId": "ai-cliche",
        "kind": "house-style",
        "sourceTitle": "TransCreate rulebook: AI cliches",
        "sourceUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md#house-style-ai-cliches",
        "checkedAt": "2026-12-19",
        "ruleVersion": "0.2.4"
      }
    }
  ],
  "summary": "Reddit: 84/100, fail. 1 critical, 0 warnings, 0 info. 1 critical issue must be fixed.",
  "rulebook": {
    "version": "0.2.4",
    "reviewedAt": "2026-12-19",
    "docUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md"
  }
}
```

Platforms: `reddit | x | hackernews | producthunt | devto`. Checks: AI/marketing clichés (core
blacklist + extensions), Chinese-English translationese, passive-voice density, adjective stacking,
link density and link-first posts, salesy-word ratio, hashtag spam, emoji density, all-caps,
upvote asks, engagement bait, and platform-specific rules (Reddit affiliation/affiliate, HN Show HN
format and signup walls, X hashtag walls/mass tagging, Product Hunt vote pods/AI-wrapper pitch,
Dev.to disclosure/clickbait/follow asks).

Every issue carries `attribution` so a reviewer can tell a published platform requirement from a
TransCreate house-style rule and check the basis: `kind` is `platform-requirement` (with that
platform's guideline URL) or `house-style` (linking the matching section of
[`docs/rulebook.md`](docs/rulebook.md)), plus `checkedAt` and the `ruleVersion` that ships it. The
result also returns the `rulebook` version. `get_platform_playbook` adds the same attribution to
every shared `ruleConstraints` entry. The registry lives in
`packages/mcp-server/src/data/rule-attribution.ts`.

### 2. `get_platform_playbook`

Input:

```json
{ "platform": "hackernews", "postType": "launch" }
```

Output shape:

```json
{
  "platform": "hackernews",
  "platformName": "Hacker News",
  "postType": "launch",
  "narrativeStructure": ["Title: Show HN + name + one literal sentence…", "…"],
  "formattingRhythm": ["Plain text. No markdown headings, bold, emoji…", "…"],
  "communityTaboos": ["A Show HN that is a landing page, waitlist, or signup wall…", "…"],
  "ruleConstraints": [
    {
      "ruleId": "hn-show-title-length",
      "section": "formattingRhythm",
      "text": "Show HN title: … 80 characters maximum.",
      "attribution": {
        "ruleId": "hn-show-title-length",
        "kind": "house-style",
        "sourceTitle": "TransCreate rulebook: working thresholds",
        "sourceUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md#house-style-working-thresholds",
        "checkedAt": "2026-12-19",
        "ruleVersion": "0.2.4"
      }
    },
    {
      "ruleId": "hn-show-title-hype",
      "section": "communityTaboos",
      "text": "No marketing adjectives in a Show HN title…",
      "attribution": {
        "ruleId": "hn-show-title-hype",
        "kind": "house-style",
        "sourceTitle": "TransCreate rulebook: tone and formatting",
        "sourceUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md#house-style-tone-and-formatting",
        "checkedAt": "2026-12-19",
        "ruleVersion": "0.2.4"
      }
    }
  ],
  "hooks": ["Show HN: I built a deterministic linter for launch copy", "…exactly five…"],
  "notes": ["Community-specific rules override this playbook…", "…"]
}
```

`postType`: `launch | build_in_public | ask_feedback | reply`. Always exactly five hooks.

### 3. `decode_thread_vibe`

Input:

```json
{ "foreignText": "OP is right. ELI5? IMO this is a mid take. /s", "platform": "reddit" }
```

Output shape:

```json
{
  "platform": "reddit",
  "platformName": "Reddit",
  "vibe": "Defensive, mocking, or combative…",
  "vibeSignals": ["Sarcasm marker(s): /s…", "…"],
  "subtext": "The writer is arguing with a position…",
  "subtextSignals": ["Hedging (“imo”) may be politeness…", "…"],
  "slang": [{ "term": "ELI5", "meaning": "explain like I'm five", "nuance": "…", "kind": "abbreviation", "occurrences": 1 }],
  "sarcasm": [{ "marker": "/s", "reading": "…", "caution": "…" }],
  "objections": [{ "id": "prompt-wrapper", "quote": "…", "premise": "the product is only a prompt or API wrapper…", "replyHint": "Name the deterministic mechanism…" }],
  "culturalCues": ["Reddit: …", "…"],
  "replyAngles": [{ "label": "Answer the technical objection first", "stance": "low-risk", "text": "…", "whyItWorks": "…", "fillIn": "…" }],
  "cautions": ["The dictionary gives the usual meaning, not this thread's meaning…", "…"],
  "framework": ["Vibe: …", "Subtext: …", "Slang: …", "Cultural cues: …", "Reply angles: …", "Cautions: …"]
}
```

The dictionary covers HN, Reddit, X, Product Hunt, Dev.to, and common Chinese forum slang, plus
sarcasm markers. Technical objections come back as `{ id, quote, premise, replyHint }` when the text
challenges the product's premise (prompt wrapper, no demand, reinventing the wheel, no moat), and the
first reply angle answers the first objection. `vibeSignals` is mutually consistent: if a sarcasm or
emphasis marker fires, the neutral fallback is omitted. It returns a scaffold and detected signals;
the host agent (or the human) fills in the final reading.

### 4. `manage_creator_persona`

Input is a discriminated union:

```json
{ "operation": "get" }
{ "operation": "set", "persona": { "productBackground": "…", "techStack": ["TypeScript"], "audience": "…", "voice": { "tone": "…", "sentenceLength": "short", "humor": "…", "do": [], "avoid": [] }, "hardConstraints": ["never fabricate facts"], "links": { "website": "", "github": "", "x": "" } } }
{ "operation": "merge", "patch": { "audience": "indie developers", "voice": { "tone": "warm but plain" } } }
```

Output:

```json
{
  "operation": "merge",
  "path": "/Users/you/.transcreate/persona.json",
  "created": false,
  "persona": { "productBackground": "…", "hardConstraints": ["never fabricate facts"], "…": "…" }
}
```

The file lives at `~/.transcreate/persona.json`. Set `TRANSCREATE_HOME` to override the directory
(tests use this so they never touch the real home). Writes are atomic (temp file + rename), the file
is `0600`, the directory is `0700`, symbolic links and malformed JSON are rejected instead of
followed or overwritten, and the hard constraint "never fabricate facts" cannot be removed.

## Platform coverage

| Platform | Audit | Playbook | Vibe decode | Native format |
| --- | --- | --- | --- | --- |
| Reddit | yes | yes | yes | short paragraphs, disclosure first, link last |
| Hacker News | yes | yes | yes | plain text, Show HN, usable link, no vote ask |
| X | yes | yes | yes | hook line, one idea, 0–2 tags |
| Product Hunt | yes | yes | yes | tagline, maker first comment, demo |
| Dev.to | yes | yes | yes | tutorial, code block, tags, canonical URL |

## Architecture

```
Claude Code / OpenCode / Cursor
        │
        ├── Skill: packages/skill/transcreate-social (Markdown + references)
        │
        └── MCP stdio: packages/mcp-server (transcreate-mcp-server)
                │
                ├── audit_social_post
                ├── get_platform_playbook
                ├── decode_thread_vibe
                └── manage_creator_persona
                        │
                        ▼
                packages/core (@transcreate/core)
                platform rules · blacklist · prompt contracts · validation
```

No network calls. No key. No telemetry. The only local state is the optional persona file. The
published MCP server bundles `@transcreate/core`, so one npx package is enough. `quota-router` and
`growth-agent` sit outside this runtime: they are optional internal automation for maintainers.

## Development

```sh
pnpm -r typecheck   # strict TypeScript in core and mcp-server
pnpm -r test        # Vitest: core + MCP tools + server transport
pnpm -r build       # core dist, then mcp-server dist with bin
```

Tests cover happy paths, invalid/missing input, empty/punctuation-only/long text, every platform
boundary, known bad copy failing, clean copy passing, persona get/set/merge, atomic writes, file
permissions, symlink and malformed-JSON safety, and a real in-memory MCP client/server round trip.
Current suite: **332 tests** (core 123, MCP server 82, quota router 46, growth agent 81; the Skill
is prose-only). `node scripts/docs-truth.mjs` re-counts them and CI fails when these numbers drift.

## Why the extension was archived

The old Chrome MV3 extension is in [`archive/extension`](./archive/extension/README.md). It shipped
WXT/React plus an ONNX runtime and a local transformer model, which made the build heavy (~43 MB)
and the UX fragile across host editors. The valuable part was always the rules and the workflow, not
another on-device model. The active project is the Skill + MCP server. The extension source is kept
for history and is not installed, typechecked, tested, or built.

## Launch checklist

- [x] `pnpm -r typecheck && pnpm -r test && pnpm -r build` green on Node 22 and Node 24 (CI runs
      both; the Node 24 job landed on 2026-12-14).
- [x] Tag `v0.2.3` and publish release notes that mark the extension archived.
- [ ] Verify `npx -y transcreate-mcp-server` and the OpenCode/Cursor configs on a clean machine.
- [x] Record a 30-second demo: press-release draft → audit fail → native rewrite → audit pass.
- [x] Add GitHub topics: `mcp`, `model-context-protocol`, `agent-skill`, `transcreation`,
      `reddit`, `hacker-news`, `developer-marketing`.
- [x] Publish `transcreate-mcp-server@0.2.3` to npm (`pnpm publish`; `prepublishOnly` rebuilds and
      `npm pack` has been smoke-tested) and confirm the npx handshake.
- [x] Publish `transcreate-mcp-server@0.2.4`, tag `v0.2.4`, and create the GitHub release with the
      per-rule attribution and quoted-translationese changes.
- [ ] Add issue templates and a `good first issue` for new platform rules.
- [ ] Run the tool on this repository's own launch post and publish the audit result.
- [ ] Run `pnpm growth:campaign`, then post the Show HN and Reddit versions from
      `campaigns/v0.2-launch/`, updated with the new positioning and the audit score.
- [x] Add a CI matrix for Node 22 and 24; keep `--frozen-lockfile`.

## License

MIT. See [CONTRIBUTING.md](./CONTRIBUTING.md), [PRIVACY.md](./PRIVACY.md), and [SECURITY.md](./SECURITY.md).
