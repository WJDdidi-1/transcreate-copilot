# Dev.to article

**Title:** How I rebuilt a Chrome extension as a deterministic MCP server

**Tags:** mcp, typescript, opensource, ai

I shipped a Chrome MV3 extension with an in-page editor and an on-device ONNX model. It worked. It was also about 43 MB, depended on WXT and React, and broke whenever Reddit or X changed their editor DOM. So I archived it.

The useful part was never the browser bundle. It was the rule set: what makes a launch post sound like a press release, and what each community punishes. I rebuilt that part as a stdio MCP server.

## What the server does

Four tools, all local and deterministic:

- `audit_social_post`: score a draft, return every issue with a fix
- `get_platform_playbook`: narrative structure, rhythm, taboos, five hooks
- `decode_thread_vibe`: known slang, sarcasm markers, and reply angles from a local dictionary
- `manage_creator_persona`: a local JSON persona with an unremovable "never fabricate facts" constraint

No external LLM API. The host agent supplies the model; the server only applies rules.

## How the three-layer audit works

The audit combines three layers:

1. A shared blacklist from `@transcreate/core`, extended with extra phrases.
2. Translationese rules: paired connectors, essay enumeration, agentless passive, "in today's fast-paced world" openers, and effort framing.
3. Platform hard-sell rules: Reddit link density, X hashtag walls, HN Show HN signup walls, Product Hunt vote pods, Dev.to undisclosed affiliate links.

It returns a score from 0 to 100. Starting from 100, critical issues subtract 20 points, warnings subtract 6, and info subtracts 0, with smaller adjustments for specificity (-14 to +6) and sentence variety (-6 to +4). Pass requires no critical issues and a score of at least 60.

```ts
import { auditSocialPost } from "transcreate-mcp-server";

const result = auditSocialPost({
  text: "Thrilled to announce our game-changing dev tool!",
  platform: "devto",
});
// result.pass === false; every issue carries a rule id and a suggested fix
```

## Wiring it into an agent

The server is a normal MCP stdio process. Claude Code, OpenCode, and Cursor can launch it with `node packages/mcp-server/dist/bin.js`. A companion Agent Skill (`packages/skill/transcreate-social/SKILL.md`) sits alongside it as Markdown and tells the host agent to run the audit loop.

The skill does not call a model by itself. It relies on the host's existing model for generation and on the local server for verification.

## What is missing

- The rules cover five platforms, not every community.
- The dictionary detects known slang and sarcasm markers; it does not understand arbitrary context.
- The server is published as `transcreate-mcp-server` on npm; the repository path still works for local builds.
- The archived extension is unsupported.

Build the server and point your agent at it:

```sh
git clone https://github.com/WJDdidi-1/transcreate-copilot
cd transcreate-copilot && pnpm install && pnpm -r build
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

Or install the published package: `claude mcp add transcreate -- npx -y transcreate-mcp-server`

If you have a launch post that keeps getting removed, what rule would you add? A concrete phrase and its replacement is more useful than "write better".
