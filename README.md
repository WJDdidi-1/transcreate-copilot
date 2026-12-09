# TransCreate Copilot

**Write like a native of the community, not like a translation.**

TransCreate Copilot is an open-source cross-language / cross-cultural transcreation toolkit. It
turns a native-language draft into expression that sounds like it came from a long-time member of
a target community — and decodes foreign posts so you understand what they actually mean.

English | [简体中文](./README_ZH.md)

## The pain points

- **Translationese.** Grammatically correct English that no native speaker would write. Literal
  idioms, over-formal connectors, "Firstly / Secondly / Lastly", and four-character Chinese
  phrases rendered word-for-word.
- **AI marketing voice.** "Thrilled to announce", "game-changer", "seamless integration",
  "elevate your workflow". Every platform's users can smell it instantly, and Reddit will
  downvote it into oblivion.
- **Not understanding the community.** A launch post is welcome in r/SideProject, removed in
  r/programming, and mocked on X. Product Hunt rewards maker-to-maker transparency; X rewards a
  sharp hook. Translating the words is not enough — you need the unwritten rules.
- **Missing subtext.** A foreign reply that looks friendly may be sarcastic. An abbreviation may
  carry a status judgment. Without cultural decoding, you answer the literal sentence and miss
  the actual conversation.

## What is in this repository

| Deliverable | Path | What it does |
| --- | --- | --- |
| Cross-cultural engine | `packages/core` (`@transcreate/core`) | Platform rule library, prompt pipeline, strict-JSON validation, BYOK OpenAI-compatible client with structured fault tolerance. Pure TypeScript + zod + vitest, no Node-only imports, browser-bundleable. |
| Agent Skill | `packages/skill/transcreate-social` | A standard `SKILL.md` plus Reddit / X / Product Hunt / anti-AI references for OpenCode, Claude Code, or any Agent Skills host. |
| Chrome extension | `apps/extension` | Manifest V3, WXT + React + Tailwind. In-page selection vibe check and a transcreation drawer on Reddit, X, and Product Hunt. |
| Docs | `README.md`, `README_ZH.md` | This file and its Chinese counterpart. |

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│ Chrome MV3 extension (apps/extension)                               │
│                                                                     │
│  Popup / Options ────── chrome.storage.local (BYOK key + config)    │
│        │                                                            │
│  Content script (Shadow DOM, only 4 sites)                          │
│    ├─ selection marker ──► vibe check panel                         │
│    └─ floating drawer ───► transcreation + copy / insert            │
│        │                                                            │
│        └──── chrome.runtime messages ────► Background service worker│
│                                              │ fetch POST           │
│                                              ▼                      │
│                                   {baseUrl}/chat/completions        │
└─────────────────────────────────────────────────────────────────────┘
                              │ imports
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│ @transcreate/core (pure TypeScript, no fs/path/node:*)              │
│                                                                     │
│  platforms/  reddit · x · producthunt · resolver (www/subdomains)    │
│  prompts/    transcreate (3 variants + warnings + clichés)          │
│              vibeCheck (vibe + subtext + slang + reply angles)      │
│  client/     fetch · AbortController timeout · zod validation        │
│              fence/prose-tolerant JSON extraction · typed errors     │
└─────────────────────────────────────────────────────────────────────┘
                              │ same rules
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Agent Skill (packages/skill)                                        │
│  4-step workflow: intent → platform rules → 3 drafts → self-check   │
└─────────────────────────────────────────────────────────────────────┘
```

## Traditional translation vs TransCreate

### 1. Reddit launch post

**Source (Chinese):**
> 我们非常激动地宣布，经过团队不懈努力，我们的 AI 效率工具终于上线了！它可以无缝集成到你的工作流中，助你提升 10 倍生产力。

**Traditional translation:**
> We are very excited to announce that, after our team's unremitting efforts, our AI
> productivity tool is finally launched! It can seamlessly integrate into your workflow, helping
> you improve your productivity by 10x.

**TransCreate (Reddit):**
> I kept losing about an hour a day to a stupid part of my job: turning messy meeting notes into
> tickets. So I built a small tool that does that one thing. It's live today.
>
> It's free while I figure out whether this is a me problem or a real one. Happy to share what
> didn't work — the first version tried to summarize everything and was useless.
>
> Curious how other people handle the notes-to-tickets gap.

Why: a concrete personal problem replaces the announcement, "10x" and "seamless" disappear,
affiliation is disclosed, and a real question replaces the CTA. The failure detail is the trust
signal.

### 2. X opinion post

**Source (Chinese):**
> 很多人都在讨论 AI 会不会取代程序员。我认为不会，因为真正的瓶颈不是写代码，而是理解需求。

**Traditional translation:**
> Many people are discussing whether AI will replace programmers. I think it will not, because
> the real bottleneck is not writing code, but understanding requirements.

**TransCreate (X):**
> AI isn't replacing programmers. It's replacing the part of the job we all wish we could skip:
> typing.
>
> The bottleneck was never code. It was figuring out what the customer actually wants.

Why: contractions, one idea, a hook, and a second line that pays it off. The translated version is
an essay; the transcreated version is a post.

### 3. Product Hunt first comment

**Source (Chinese):**
> 我们是一个由两人组成的团队，做了一款帮助独立开发者写 Reddit 帖子的工具。希望得到大家的反馈。

**Traditional translation:**
> We are a two-person team. We made a tool that helps indie developers write Reddit posts. Hope
> to get everyone's feedback.

**TransCreate (Product Hunt):**
> We're two people. I write infrastructure code, my co-founder writes copy, and we both hate
> posting on Reddit.
>
> So we built a checker that flags translationese and launch-speak before you hit submit. It's
> rough around the edges — the subreddit rule parser is the part we're least sure about.
>
> Tell us where it gets your community wrong. That's the feedback that actually helps.

Why: names the team, shows the real relationship to the problem, admits a specific weakness, and
asks for the kind of feedback Product Hunt makers can actually give.

### 4. Decoding a reply

**Foreign text:** `ngl the demo slaps but the pricing is kinda mid`

**Literal reading:** "Honestly the demo slaps but the pricing is kind of middle."

**Vibe check:**
- **Vibe:** playful, genuinely impressed, mildly disappointed.
- **Subtext:** they want to like it; pricing is the blocker, not the product.
- **Slang:** `ngl` = not gonna lie; `slaps` = is excellent; `mid` = mediocre, often affectionate
  rather than hostile.
- **Reply angle:** "fair — what would make the pricing work for you?" (direct, non-defensive,
  invites a concrete answer).

## Quick start

Requirements: Node.js 22.12+ and pnpm 11+ (this repo pins pnpm in `package.json`).

```bash
git clone https://github.com/your-org/transcreate-copilot.git
cd transcreate-copilot
pnpm install
```

No API key is needed for development or tests; every network call is mocked.

### Verify the whole repository

```bash
pnpm -r typecheck
pnpm -r test
pnpm -r build
```

Or run the full gate in one line:

```bash
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

### Build the extension and load it in Chrome

```bash
pnpm --filter @transcreate/core build
pnpm --filter extension build
```

The unpacked extension is written to `apps/extension/.output/chrome-mv3`.

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
4. Click the TransCreate Copilot icon, fill in:
   - **API Base URL** — any OpenAI-compatible endpoint, e.g. `https://api.openai.com/v1`.
   - **API Key** — your own key (BYOK).
   - **Model Name** — e.g. `gpt-4o-mini` or any model the endpoint serves.
   - **Default native language** — e.g. `Simplified Chinese`.
   - **Persona Bio** — optional background so variants keep your voice.
5. Click **Test connection**, then **Save settings**.
6. Visit Reddit, X, or Product Hunt:
   - Select foreign text → click **Decode vibe**.
   - Click the floating **TransCreate** button (or press `Alt+Shift+T`) → paste a draft → choose a
     tone → generate three variants, cultural warnings, and blocked AI clichés.
   - **Copy** or **Insert** a variant into the focused input/editor.

For live development with HMR:

```bash
pnpm dev:extension
```

### Install the Agent Skill

OpenCode, project-local:

```bash
mkdir -p .opencode/skills
cp -R packages/skill/transcreate-social .opencode/skills/
```

OpenCode, global:

```bash
mkdir -p ~/.config/opencode/skills
cp -R packages/skill/transcreate-social ~/.config/opencode/skills/
```

Claude Code, project-local:

```bash
mkdir -p .claude/skills
cp -R packages/skill/transcreate-social .claude/skills/
```

Claude Code, global:

```bash
mkdir -p ~/.claude/skills
cp -R packages/skill/transcreate-social ~/.claude/skills/
```

Restart the agent session. The skill's description tells the agent when to use it; you can also
invoke it by name. See [packages/skill/README.md](./packages/skill/README.md) for details and other
agents.

### Use the engine directly

```ts
import { callTranscreate, callVibeCheck, resolvePlatform } from "@transcreate/core";

const platform = resolvePlatform("https://www.reddit.com/r/webdev/comments/abc");
if (!platform) throw new Error("Unsupported community");

const result = await callTranscreate(
  { baseUrl: "https://api.openai.com/v1", apiKey: "sk-...", model: "gpt-4o-mini" },
  {
    sourceText: "我们做了一款帮助独立开发者写 Reddit 帖子的工具。",
    sourceLang: "Simplified Chinese",
    targetPlatform: platform.id,
    tone: "casual",
  },
);

if (result.ok) {
  console.log(result.data.variants);
} else {
  console.error(result.error.kind, result.error.message);
}
```

Every call returns a discriminated result. Failures are classified as `config`, `invalid_input`,
`network`, `timeout`, `http`, `invalid_response`, `invalid_json`, or `invalid_shape`; callers never
receive a raw `JSON.parse` exception.

## BYOK, privacy, and permissions

- **BYOK:** the user supplies the API base URL, key, and model. There is no TransCreate backend,
  account, telemetry, or proxy service.
- **Storage:** the key and configuration live in `chrome.storage.local`. Content scripts only
  receive a public settings object (`hasApiKey`, language, persona) — never the key.
- **Network:** every LLM request is made by the background service worker, so pages never hit
  CORS and the key is not exposed to page scripts.
- **`host_permissions: ["https://*/*"]`:** required because a BYOK endpoint can be any
  OpenAI-compatible HTTPS service (OpenAI, OpenRouter, Groq, a self-hosted gateway, ...). The
  extension only sends requests to the base URL the user saved. Content scripts are matched only
  on `reddit.com`, `x.com`, `twitter.com`, and `producthunt.com`; the extension does not read or
  modify other sites.
- **Minimal API permissions:** `storage` and `activeTab` only. No `tabs`, no `webRequest`, no
  clipboard permission (the UI uses the Clipboard API with a DOM fallback).

## Repository layout

```
transcreate-copilot/
├── apps/
│   └── extension/                  # WXT + React + Tailwind MV3 extension
│       ├── entrypoints/            # background, content, popup, options
│       ├── components/             # SettingsPage, ContentApp
│       ├── lib/                    # settings, messaging, clipboard, insert
│       └── wxt.config.ts
├── packages/
│   ├── core/                       # @transcreate/core
│   │   ├── src/platforms/          # reddit, x, producthunt, registry/resolver
│   │   ├── src/prompts/            # transcreate, vibeCheck, shared context
│   │   ├── src/client/             # json extraction + LLM client
│   │   └── tests/                  # 50 Vitest tests
│   └── skill/
│       ├── transcreate-social/     # SKILL.md + references/
│       └── README.md
├── .github/workflows/ci.yml
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── README_ZH.md
```

## Development commands

| Command | Purpose |
| --- | --- |
| `pnpm -r typecheck` | Strict TypeScript across all packages and the extension. |
| `pnpm -r test` | Vitest suite for the core engine (platform, prompts, JSON, client). |
| `pnpm -r build` | Build core (`dist`) and extension (`.output/chrome-mv3`). |
| `pnpm --filter @transcreate/core test` | Run only the engine tests. |
| `pnpm dev:extension` | WXT dev server with HMR. |

CI runs exactly `pnpm -r typecheck && pnpm -r test && pnpm -r build` on push and pull requests.

## Design notes

- **Rules are data.** Each platform rule is a zod-validated object. Prompts render the rule
  verbatim, so adding a community means adding a rule file and tests, not rewriting prompt prose.
- **Host resolution is defensive.** `www.`, arbitrary subdomains, ports, trailing dots, and the
  `twitter.com` → `x.com` alias all resolve; lookalike hosts such as `reddit.com.evil.example`
  do not.
- **The JSON contract is enforced twice.** The prompt demands a strict shape, and zod validates
  the parsed response. Fenced JSON, leading prose, and trailing commentary are tolerated.
- **The shadow root is non-negotiable.** Reddit and X have aggressive global CSS; the UI is
  mounted in a Shadow DOM with isolated events so the page cannot style or capture it.

## Known limitations

- Chrome / Chromium only. Firefox and Safari are not packaged.
- Output quality depends on the model the user brings; small models may fail the strict schema
  more often (the UI surfaces a readable error and a retry button).
- Platform rules are broad defaults, not a live mirror of every subreddit's rules. Always read the
  specific community's sidebar; the prompt asks the model to respect the subreddit when given one.
- Insertion is best-effort on rich editors (X's composer, contenteditable fields); when no editable
  field is focused, the variant is copied instead.
- The tool sharpens expression and flags cultural risk; it does not fact-check claims or verify
  that the user's product actually works.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). New platform rules, prompt improvements, and regression
tests are welcome. Please keep `packages/core` free of Node-only imports.

## License

MIT — see [LICENSE](./LICENSE).
