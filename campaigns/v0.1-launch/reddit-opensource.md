# r/OpenSource

**Title:** Open-source transcreation engine: platform rules as data, a zero-key Chrome extension, and a quota-aware build pipeline

I kept watching good projects get ignored for a writing problem, not a product problem. The post was accurate, but it opened like a press release and used the same three phrases every launch uses.

TransCreate Copilot is my attempt to separate the two. It is a TypeScript monorepo, MIT licensed, with three parts:

**1. A rules engine (`@transcreate/core`)**
Platform rules are data, not prompt vibes: community culture, banned phrases, structure, and red flags for Reddit, X, and Product Hunt. The prompt pipeline renders those rules and validates the model's JSON response. The package is browser-safe, so the extension can bundle it.

**2. A zero-key extension**
Chrome MV3 + WXT + React. It uses Chrome's built-in AI when available, a local Ollama model if you run one, or builds a complete super prompt for ChatGPT/Gemini/Claude/DeepSeek. No account, no server.

**3. A small agent layer**
A quota router for the maintainer's own paid model subscriptions, plus a growth agent that drafts launch copy and classifies feedback with local rules first.

Known limits, plainly:

- Three platforms, not every community. Adding a platform means adding a rule file, but someone has to write it.
- The copy review is only as good as the rules. The model can still flatten a distinctive voice.
- The growth agent's posting connectors are untested against live accounts. `DRY_RUN=true` is the default for a reason.

If you maintain a community or a launch-heavy project, what rule would your platform add? That is the contribution that helps most.
