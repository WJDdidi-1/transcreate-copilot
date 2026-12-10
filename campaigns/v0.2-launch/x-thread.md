# X thread — v0.2.0

Post 1:
I write Chinese drafts, then spend an hour making them sound like a person wrote them in English. So I built a small tool for the annoying part.

Post 2:
TransCreate is now two things: an Agent Skill and a local MCP server. It rewrites for a specific community — Reddit, Hacker News, X, Product Hunt, Dev.to — and audits the result before you post.

Post 3:
The audit is deterministic. It checks AI clichés, Chinese-English translationese, link density, salesy wording, hashtag spam, and platform rules like Show HN signup walls. No external LLM API. Your agent supplies the model.

Post 4:
The loop is generate -> audit -> fix -> re-audit. A critical issue means fail, even at a high score. The rules are opinionated and English-centric; a native speaker can still find phrasing they miss.

Post 5:
It's open source, MIT, and early. The rules are the part I trust. The model output is the part I trust least. If it flattens your voice, that's a bug.

Post 6:
Try it on one post you're nervous about. Which sentence still sounds translated? I'll turn the worst ones into rules.

Post 7:
Repo: https://github.com/WJDdidi-1/transcreate-copilot
