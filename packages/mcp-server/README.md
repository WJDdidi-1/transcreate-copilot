# transcreate-mcp-server

Deterministic cross-cultural transcreation over MCP stdio. No external LLM API, no key, no network
calls, no telemetry.

The server exposes four tools:

| Tool | What it does |
| --- | --- |
| `audit_social_post` | Score a draft 0–100 against AI clichés, translationese, and platform hard-sell rules; return `pass`, `rulebook` version, and every issue with excerpt, index, fix, and attribution (`kind`: `platform-requirement` or `house-style`, source URL, date checked, rule version). Quoted, inline-code, and blockquote examples are informational only. |
| `get_platform_playbook` | Native narrative structure, formatting rhythm, taboos, and exactly five hooks for one platform and post type; matching audit rule ids appear in `ruleConstraints` with the same attribution. |
| `decode_thread_vibe` | Mood, subtext, slang, sarcasm markers, technical objections with reply hints, cultural cues, cautions, and three reply-angle scaffolds for a foreign thread. |
| `manage_creator_persona` | Read, replace, or merge the persona at `~/.transcreate/persona.json` (override with `TRANSCREATE_HOME`). |

Supported platforms: Reddit, Hacker News, X, Product Hunt, Dev.to. Post types: `launch`,
`build_in_public`, `ask_feedback`, `reply`.

## Run it with npx (recommended)

`npx -y transcreate-mcp-server` fetches the published package from npm and starts the stdio
server. No global install is required.

**Claude Code**

```sh
claude mcp add transcreate -- npx -y transcreate-mcp-server
```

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

## Run it from a local source build

```sh
git clone https://github.com/WJDdidi-1/transcreate-copilot.git
cd transcreate-copilot
pnpm install
pnpm --filter transcreate-mcp-server build
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

The build bundles `@transcreate/core` into `dist/index.js` and `dist/bin.js`, so the published
tarball is self-contained apart from the normal `@modelcontextprotocol/sdk` and `zod` dependencies.
`dist/bin.js` starts with `#!/usr/bin/env node` and is executable after the build.

## Smoke test without a host

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | npx -y transcreate-mcp-server
```

The `tools/list` response contains `audit_social_post`, `get_platform_playbook`,
`decode_thread_vibe`, and `manage_creator_persona`.

## Requirements and state

- Node.js 22.12 or newer.
- The only local state is `~/.transcreate/persona.json` (or `$TRANSCREATE_HOME/persona.json`).
  Writes are atomic, the file is `0600`, the directory is `0700`, and the hard constraint
  "never fabricate facts" cannot be removed.

## Links

- Repository and full docs: <https://github.com/WJDdidi-1/transcreate-copilot>
- Skill (two-pass writing workflow): `packages/skill/transcreate-social`
- License: MIT
