# TransCreate Copilot

**Write like a native of the community, not like a translation. Works with no API key.**

TransCreate Copilot is an open-source cross-language / cross-cultural transcreation toolkit. It
turns a native-language draft into expression that sounds like it came from a long-time member of
a target community — and decodes foreign posts so you understand what they actually mean.

Out of the box the Chrome extension needs **no API key, no account, and no TransCreate server**.
It runs on Chrome's built-in AI when available, can use a local Ollama model, and otherwise
assembles a complete super prompt you can copy into ChatGPT, Gemini, Claude, or DeepSeek. A custom
OpenAI-compatible API key is still available as an advanced option.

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
| Cross-cultural engine | `packages/core` (`@transcreate/core`) | Platform rule library, prompt pipeline, strict-JSON validation, zero-key super-prompt builder, Chrome built-in AI adapter, Ollama discovery, and a BYOK OpenAI-compatible client with structured fault tolerance. Pure TypeScript + zod + vitest, no Node-only imports, browser-bundleable. |
| Agent Skill | `packages/skill/transcreate-social` | A standard `SKILL.md` plus Reddit / X / Product Hunt / anti-AI references for OpenCode, Claude Code, or any Agent Skills host. |
| Chrome extension | `apps/extension` | Manifest V3, WXT + React + Tailwind. In-page selection vibe check and a transcreation drawer on Reddit, X, and Product Hunt. |
| Quota router | `packages/quota-router` (`@transcreate/quota-router`) | Quota-aware model scheduler: OpenCode Go builder, Antigravity Pro review gate, ZCode emergency pool, local static fallback. Snapshot state, append-only usage log, CLI, and `.orca/routing.json`. |
| Growth agent | `packages/growth-agent` (`@transcreate/growth-agent`) | Launch-copy generation plus X / Reddit / Dev.to / GitHub feedback connectors, local-first intent classification, regression fixtures, and a token-frugal fix queue. Dry run by default. |
| Workflow | `.orca/WORKFLOW.md` | Branch → static gate → PR → quota-aware review → squash merge → campaign/release, with the three quota policies and the reviewer budget rules. |
| Docs | `README.md`, `README_ZH.md` | This file and its Chinese counterpart. |

## Quota-aware engineering loop

Paid model quota is treated as a product constraint, not documentation. The router reads
`.orca/quota-state.json`, falls back to conservative safe defaults when it is missing or stale, and
logs every decision to `.orca/usage-log.jsonl`.

```sh
pnpm quota:check          # water levels, active protections, routes for T1/T2/T3
pnpm quota:update -- --opencode-5h 62 --opencode-week 40 --opencode-30d 30 \
  --antigravity-5h 25 --antigravity-week 55 --zcode-5h 30 --zcode-week 80
./scripts/multi-model-review.sh campaigns   # zero-cost gate first, then the review handoff
```

- **OpenCode Go** is the builder; it degrades only above 80% of 5h or 85% of 30d.
- **Antigravity Pro** reviews only three nodes; at 70% 5h/weekly the non-blocking review becomes a
  local static fallback.
- **ZCode Max** is weekly-protected at 75% and needs >40% of its 5h window to be used as a burst
  backup.

Launch copy and the feedback loop:

```sh
pnpm growth:campaign      # campaigns/v0.1-launch/
pnpm growth:poll          # DRY_RUN=true by default
```

Fill `.env` from `.env.example` only for the platforms you actually use. `.env` is git-ignored.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│ Chrome MV3 extension (apps/extension)                               │
│                                                                     │
│  Popup / Options ────── chrome.storage.local (mode + optional key)  │
│        │                                                            │
│  Content script (Shadow DOM, only 4 sites)                          │
│    ├─ selection marker ──► vibe check panel                         │
│    └─ floating drawer ───► transcreation + copy / insert            │
│        │                                                            │
│        └──── chrome.runtime messages ────► Background service worker│
│                                              │ engine router         │
│                                              ├─ 1. Chrome built-in AI│
│                                              │    (LanguageModel)    │
│                                              ├─ 2. Ollama /v1       │
│                                              ├─ 3. custom API (BYOK)│
│                                              └─ 4. super-prompt      │
│                                                   bridge → web AI   │
└─────────────────────────────────────────────────────────────────────┘
                              │ imports
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│ @transcreate/core (pure TypeScript, no fs/path/node:*)              │
│                                                                     │
│  platforms/  reddit · x · producthunt · resolver · length limits     │
│  prompts/    transcreate (3 variants + warnings + clichés)          │
│              vibeCheck (vibe + subtext + slang + reply angles)      │
│              superPrompt (paste-ready zero-key brief + web-AI URLs) │
│  client/     built-in AI · Ollama discovery · fetch + timeout        │
│              zod validation · fence/prose-tolerant JSON extraction   │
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
4. That is it — the default **No API** mode needs no setup. Open the popup only if you want to
   switch engines or set your native language and persona.
5. Visit Reddit, X, or Product Hunt:
   - Select foreign text → click **Decode vibe**.
   - Click the floating **TransCreate** button (or press `Alt+Shift+T`) → paste a draft → choose a
     tone → generate three variants, cultural warnings, and blocked AI clichés.
   - **Copy** or **Insert** a variant into the focused input/editor.
   - If no on-device engine is available, the drawer shows **"No key needed — copy this prompt or
     open web AI"** instead of an error. Copy the assembled prompt or open your chosen web AI.

For live development with HMR:

```bash
pnpm dev:extension
```

### Three ways to generate (zero-key first)

The engine router tries each option in order and **never dead-ends** on a missing key:

| Mode | Setup | What happens |
| --- | --- | --- |
| **1. No API (default)** | None | Chrome built-in AI (`LanguageModel`) runs the same prompt fully on-device. If unavailable, the extension assembles a complete super prompt locally and copies/opens it in ChatGPT, Gemini, Claude, or DeepSeek. |
| **2. Local Ollama** | Install Ollama, run `ollama serve`, pull a model, click **Detect models** | Lists installed models from Ollama's `/api/tags`, then runs transcreation through the local OpenAI-compatible `/v1/chat/completions` endpoint. No key, nothing leaves the machine. |
| **3. Custom API key** | Base URL, key, model | Any OpenAI-compatible endpoint (OpenAI, OpenRouter, Groq, a self-hosted gateway, ...). This is the advanced BYOK option. |

Fallback order inside a request: **Chrome built-in AI → Ollama (when selected or already
configured) → custom API (when a key is saved) → super-prompt bridge**. A failure in one engine is
a readable note and a fallback, not an error wall.

#### Chrome built-in AI requirements

- A supported Chrome / Chromium version with the `LanguageModel` (Prompt API) available.
- The on-device model downloaded. The settings page shows `Ready`, `Model not downloaded`, or
  `Not available here`; if it is downloadable, open `chrome://components` and download the
  on-device model.
- Generation runs in the background service worker, never in the page's main world.

#### Ollama setup

```bash
# install Ollama from https://ollama.com, then:
ollama serve
ollama pull llama3.2
```

In settings choose **Local Ollama**, keep the default `http://localhost:11434/v1`, click
**Detect models**, and pick one. If Ollama is not running the UI shows a readable hint (`ollama
serve`) instead of crashing.

#### Web-AI bridge

The bridge is a local prompt builder in `@transcreate/core`. It includes platform culture, the
anti-AI blacklist, tone guidance, length limits, layout rules, and the strict JSON contract. One
click copies the full prompt; the chosen web AI opens in a new tab. ChatGPT receives the prompt in
its `?q=` query when it fits; Gemini, Claude, and DeepSeek open their chat page and rely on the
clipboard. The target is configurable in settings.

Chrome's built-in AI needs no key; the bridge needs no key; only **Custom API key** mode does.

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

Build a zero-key super prompt with no configuration at all:

```ts
import { buildTranscreateSuperPrompt, buildWebAiUrl } from "@transcreate/core";

const { prompt } = buildTranscreateSuperPrompt({
  sourceText: "我们做了一款帮助独立开发者写 Reddit 帖子的工具。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit",
  tone: "casual",
});

const { url, target, includedInQuery } = buildWebAiUrl(prompt, "chatgpt");
console.log(target.label, includedInQuery, url);
```

The same module exposes `buildVibeCheckSuperPrompt`, `checkBrowserAiAvailability`,
`transcreateWithBrowserAi`, `listOllamaModels`, and `ollamaTagsUrl` for the other zero-key engines.

## Zero-key first, privacy, and permissions

- **No key by default:** Chrome built-in AI and the copy/open web-AI bridge never require a key,
  account, or network call from the extension. A custom API key is opt-in.
- **Local first:** when Chrome built-in AI is unavailable, the router can use Ollama on
  `localhost`. Only **Custom API key** mode sends data to a remote endpoint.
- **Storage:** mode, model names, language, persona, and an optional key live in
  `chrome.storage.local`. Content scripts only receive a public settings object (mode, language,
  persona, `hasApiKey`) — never the key.
- **Network:** every remote LLM request is made by the background service worker, so pages never
  hit CORS and the key is not exposed to page scripts. Built-in AI runs on-device; Ollama requests
  stay on localhost; the bridge itself makes no request.
- **`host_permissions`:** `https://*/*` is still required because a custom endpoint (or an HTTPS
  Ollama host) can be any user-supplied origin. `http://localhost/*` and `http://127.0.0.1/*` are
  required for the default local Ollama daemon. The extension only sends requests to the base URL
  the user saved. Content scripts are matched only on `reddit.com`, `x.com`, `twitter.com`, and
  `producthunt.com`; the extension does not read or modify other sites.
- **Minimal API permissions:** `storage` and `activeTab` only. No `tabs`, no `webRequest`, no
  clipboard permission (the UI uses the Clipboard API with a DOM fallback).
- **Privacy:** the full policy is [PRIVACY.md](./PRIVACY.md). Chrome Web Store listing copy and
  reviewer material live in [docs/store](./docs/store/README.md).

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
│   │   ├── src/platforms/          # reddit, x, producthunt, registry/resolver, limits
│   │   ├── src/prompts/            # transcreate, vibeCheck, superPrompt
│   │   ├── src/client/             # json, LLM, Ollama, Chrome built-in AI
│   │   └── tests/                  # 78 Vitest tests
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
| `pnpm -r test` | Vitest suite for the core engine (platforms, prompts, super prompt, JSON, LLM, Ollama, built-in AI). |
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
- **The engine router never dead-ends.** Built-in AI, Ollama, and the custom client all return the
  same validated shape. If every direct engine is unavailable, the router builds a super prompt
  from the exact same rules instead of showing a key error.
- **The bridge is pure.** `buildTranscreateSuperPrompt` / `buildVibeCheckSuperPrompt` read no
  storage, key, or network. That makes the universal fallback unit-testable and independent of
  Chrome APIs.
- **The shadow root is non-negotiable.** Reddit and X have aggressive global CSS; the UI is
  mounted in a Shadow DOM with isolated events so the page cannot style or capture it.

## Known limitations

- Chrome / Chromium only. Firefox and Safari are not packaged.
- **Chrome built-in AI is version- and device-dependent.** It requires a supported Chrome build
  with the `LanguageModel` API and a downloaded on-device model. Availability and download state
  are shown in settings; unavailable means an automatic fallback, not an error.
- **Web-AI URL length limits.** ChatGPT receives the prompt in `?q=` only when the encoded URL is
  under the bridge's conservative limit. Longer prompts still open the chat page and are copied to
  the clipboard; Gemini, Claude, and DeepSeek always rely on the clipboard paste.
- **Ollama must be running.** The extension auto-scans `http://localhost:11434/v1` and lists
  models, but it cannot start the daemon. A remote Ollama over plain `http://` needs a matching
  host permission (HTTPS remote hosts work with the existing `https://*/*`).
- Output quality depends on the model the user brings; small models may fail the strict schema
  more often. The router falls back, and the UI keeps a readable note and a retry button.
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
