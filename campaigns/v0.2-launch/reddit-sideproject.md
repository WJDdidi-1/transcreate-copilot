# r/SideProject

**Title:** I turned my Chrome extension into a Skill + local MCP server for launch-copy audits

I write in Chinese and publish in English. Translation was never the hard part. The hard part was the 40 minutes I spent removing the parts that sound like a press release.

I shipped a Chrome extension first. It worked, but it was heavy: an ONNX runtime and a local model, about 43 MB, and a fragile in-page editor. So I archived it and kept the part that mattered: the rules.

What it is now:

- a rules engine with platform data for Reddit, Hacker News, X, Product Hunt, and Dev.to
- a stdio MCP server with four tools: audit a post, get a platform playbook, decode a thread's vibe, manage a creator persona
- an Agent Skill that forces a generate -> audit -> fix -> re-audit loop

No external LLM API and no key. Your agent supplies the model; the server only applies deterministic rules. Reddit link drops, Show HN signup walls, X hashtag walls, and announcement-speak are all caught by rules, not by a model guess.

What it isn't:

- the rule engine is opinionated and English-centric. A native speaker can still find phrasing it misses
- it doesn't guarantee a subreddit will accept the post. r/SideProject and r/programming are different countries; read the pinned rules
- the MCP server runs from the built bin today, and installs as `@transcreate/mcp-server` once the npm release lands

I'm the person who built it. No launch metrics and no testimonials, because there aren't any yet.

Repo: https://github.com/WJDdidi-1/transcreate-copilot

If you have a launch post you're nervous about, run the audit and tell me which rule is wrong. Which sentence still gets removed when it shouldn't?
