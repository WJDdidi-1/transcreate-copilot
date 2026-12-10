# r/OpenSource

**Title:** Open-source transcreation rules: a stdio MCP server with no external LLM calls

I kept watching good projects get ignored for a writing problem, not a product problem. The post was accurate, but it opened like a press release and used the same three phrases every launch uses.

TransCreate Copilot is my attempt to separate the writing problem from the product. It is a TypeScript monorepo, MIT licensed, with three active parts:

**1. A rules engine (@transcreate/core)**

Platform rules are data: community culture, banned phrases, structure, and red flags for Reddit, Hacker News, X, Product Hunt, and Dev.to. The prompt pipeline renders those rules and validates the model's JSON response with zod.

**2. A stdio MCP server (@transcreate/mcp-server)**

Four tools on the official @modelcontextprotocol/sdk: audit_social_post, get_platform_playbook, decode_thread_vibe, and manage_creator_persona. It calls no external LLM API. The host agent supplies the model; the server is deterministic and local.

The audit is the useful part. It checks clichés, Chinese-English translationese, passive voice, adjective stacking, link density, salesy wording, hashtags, and platform-specific lines like Show HN signup walls. Output is a 0-100 score, pass/fail, and every issue with a suggested fix.

**3. An Agent Skill**

The Skill documents a two-pass loop: generate, call the audit, fix, re-audit. A critical issue means fail, even at a high score.

Known limits, plainly:

- Five platforms, not every community. Adding one means adding rules and tests.
- The rules are opinionated and English-centric. A native speaker can still find phrasing the linter misses.
- The MCP server runs from the repo today; the npm package is `@transcreate/mcp-server`.

The Chrome extension is archived in the repo. It was heavy and fragile; the rules were the valuable part.

Repo: https://github.com/WJDdidi-1/transcreate-copilot

When you maintain a community or a launch-heavy project, what rule would your platform add? Concrete phrases and concrete red flags are more useful than a general request for better localization.
