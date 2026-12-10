# Show HN

**Title:** Show HN: A deterministic launch-copy linter for Reddit and HN

I write in Chinese and publish in English. The grammar is fine; the tone is not. Launch drafts pick up press-release habits: three-item lists, "excited to share", a link in the first line.

TransCreate Copilot is a rule engine plus a stdio MCP server. It checks a draft against platform rules before you post: AI clichés, translationese, link density, salesy wording, hashtag walls, and Show HN rules like the 80-character title line and a working demo without an account.

It calls no external LLM API. Your agent supplies the model; the server applies deterministic rules and returns a score, the exact issue, and a suggested fix.

Links:

- Repo: https://github.com/WJDdidi-1/transcreate-copilot
- Claude Code: `claude mcp add transcreate -- npx -y @transcreate/mcp-server` (once the package is published)
- Or build from the repo and run `node packages/mcp-server/dist/bin.js`

The rules are opinionated and English-centric. A native speaker can still find phrasing it misses. It does not guarantee a subreddit accepts the post.

What rule would your community add? Concrete phrases are more useful than "be authentic".
