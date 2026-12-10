# MCP config examples

Replace `/absolute/path/to/transcreate-copilot` with the real checkout path, then merge the
`mcpServers` block into your host config. Build first:

```sh
pnpm install
pnpm --filter @transcreate/mcp-server build
```

| Host | File to copy | Where it goes |
| --- | --- | --- |
| Claude Code | `claude-code.json` | Project `.mcp.json`, or run `claude mcp add` instead |
| Cursor | `cursor.json` | `.cursor/mcp.json` in the project, or `~/.cursor/mcp.json` globally |
| OpenCode | `opencode.json` | `~/.config/opencode/opencode.json` (merge the `mcp` block) |

The server is a stdio process. It calls no external LLM API and needs no key. Its only local state
is `~/.transcreate/persona.json`; set `TRANSCREATE_HOME` to move that directory.

Quick smoke test without a host:

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | node /absolute/path/to/transcreate-copilot/packages/mcp-server/dist/bin.js
```
