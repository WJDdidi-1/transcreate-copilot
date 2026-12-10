# TransCreate Skill

An open-source [Agent Skill](https://code.claude.com/docs/en/skills) that teaches a local coding
agent to transcreate — not translate — a native-language draft into a post that a long-time Reddit,
Hacker News, X, Product Hunt, or Dev.to member would actually write.

The skill is plain Markdown with YAML frontmatter. It has no runtime dependencies and never calls
an API by itself; your agent's existing model does the writing. When the TransCreate MCP server is
connected, the skill adds a mandatory **generate → audit → fix → re-audit** loop.

## What is inside

```
transcreate-social/
├── SKILL.md
└── references/
    ├── reddit-rules.md
    ├── hackernews-rules.md
    ├── x-rules.md
    ├── producthunt-rules.md
    ├── devto-rules.md
    ├── writing-voice.md
    └── anti-ai-blacklist.md
```

## Install the skill

From the repository root:

```bash
./scripts/install-skill.sh
```

The script symlinks `transcreate-social` into both `~/.claude/skills` and
`~/.config/opencode/skills`, back up any real directory it finds, and is safe to run again. It
prints every link it creates.

Manual install for one host:

```bash
mkdir -p ~/.claude/skills
ln -s "$PWD/packages/skill/transcreate-social" ~/.claude/skills/transcreate-social

mkdir -p ~/.config/opencode/skills
ln -s "$PWD/packages/skill/transcreate-social" ~/.config/opencode/skills/transcreate-social
```

Project-local installs work the same way with `.claude/skills/` or `.opencode/skills/`.

## Wire the MCP server

Build it once:

```bash
pnpm install
pnpm --filter @transcreate/mcp-server build
```

Claude Code:

```bash
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

OpenCode (`~/.config/opencode/opencode.json`):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "transcreate": {
      "type": "local",
      "command": ["node", "/absolute/path/to/packages/mcp-server/dist/bin.js"],
      "enabled": true
    }
  }
}
```

Cursor (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "node",
      "args": ["/absolute/path/to/packages/mcp-server/dist/bin.js"]
    }
  }
}
```

Restart the host so it discovers the skill and the four tools. The skill detects the tool
automatically; if the server is missing it falls back to the manual checklist in `SKILL.md`.

## How the two-pass loop works

1. The agent calls `manage_creator_persona` (get) and `get_platform_playbook`.
2. It drafts in the platform's native format.
3. It calls `audit_social_post` with the exact text and platform.
4. It fixes every critical issue, re-audits, and repeats until `pass` is true and the score is 80+.
5. It returns the final text with the last audit summary and any residual warning.

## Tips

- Name the target platform and the subreddit/community in your prompt. "Reddit" is not a culture;
  r/programming and r/SideProject punish different things.
- Give the agent your real persona and constraints. The skill forbids inventing customers,
  metrics, or experiences.
- Ask for the cultural warnings; they are often more useful than the drafts.
- Run the audit before publishing. The blacklist is in `references/anti-ai-blacklist.md`; the
  canonical machine rules live in `packages/core` and the MCP server.

## License

MIT. Contributions to the rules and examples are welcome; see the repository's
`CONTRIBUTING.md`.
