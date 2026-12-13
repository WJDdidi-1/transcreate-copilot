1/ I write in Chinese and publish in English.

The grammar is fine. The tone is dead on arrival.

My first translated launch draft scored 17/100 on a rule check. I didn't see the problem until I listed every habit I kept repeating.

2/ Translated launch copy reads like a press release.

Three-item feature lists, breathless adjectives, and a link in the first line.

On Reddit, HN, or Bluesky, that register reads like an ad—and people scroll past before seeing what you built.

3/ So I built a deterministic linter for launch copy.

No external LLM API and no model call. Your agent supplies the model; the server checks the draft against fixed platform rules and returns a score plus the exact lines to fix.

4/ The honest limitation:

The rules are opinionated and English-centric, and they only cover five platforms right now (Reddit, X, HN, Product Hunt, Dev.to).

A native speaker will still catch phrasing the linter misses.

5/ If you publish in a second language: what specific phrase or habit in a launch post makes you scroll past immediately?

Source and MCP server (TransCreate Copilot):
https://github.com/WJDdidi-1/transcreate-copilot
