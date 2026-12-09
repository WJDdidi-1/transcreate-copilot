# TransCreate Skill

An open-source [Agent Skill](https://code.claude.com/docs/en/skills) that teaches a local
coding agent to transcreate — not translate — a native-language draft into a post that a
long-time Reddit, X, or Product Hunt member would actually write.

The skill is plain Markdown with YAML frontmatter. It has no runtime dependencies and never
calls an API by itself; your agent's existing model does the writing.

## What is inside

```
transcreate-social/
├── SKILL.md
└── references/
    ├── reddit-rules.md
    ├── x-rules.md
    ├── producthunt-rules.md
    └── anti-ai-blacklist.md
```

## Install in OpenCode

Project-local (recommended when the skill belongs to one repository):

```bash
mkdir -p .opencode/skills
cp -R packages/skill/transcreate-social .opencode/skills/
```

Global, available in every project:

```bash
mkdir -p ~/.config/opencode/skills
cp -R packages/skill/transcreate-social ~/.config/opencode/skills/
```

Restart the OpenCode session (or reload the project) so the skill is discovered. Then ask:
"Use the transcreate-social skill to rewrite this Chinese draft for r/webdev."

## Install in Claude Code

Project-local:

```bash
mkdir -p .claude/skills
cp -R packages/skill/transcreate-social .claude/skills/
```

Global:

```bash
mkdir -p ~/.claude/skills
cp -R packages/skill/transcreate-social ~/.claude/skills/
```

Start a new Claude Code session and invoke the skill by name, or just describe the task; the
frontmatter description is what triggers automatic use.

## Install in other agents

Any agent that supports the Agent Skills convention can use the directory as-is. For agents
without skill discovery, paste `SKILL.md` into the system prompt and attach the relevant file
from `references/` as context.

## Tips

- Name the target platform and the subreddit/community in your prompt. "Reddit" is not a
  culture; r/programming and r/SideProject punish different things.
- Give the agent your real persona and constraints. The skill forbids inventing customers,
  metrics, or experiences.
- Ask for the three variants and the cultural warnings; the warnings are often more useful
  than the drafts.
- Run the anti-AI self-check before publishing. The blacklist is in
  `references/anti-ai-blacklist.md`.

## License

MIT. Contributions to the rules and examples are welcome; see the repository's
`CONTRIBUTING.md`.
