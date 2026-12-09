# Chrome Web Store listing — English

## Store name

TransCreate Copilot

## Short description (113 characters)

Transcreate drafts into native Reddit, X, and Product Hunt posts, decode foreign vibes, and work with no API key.

## Detailed description

**Write like a native of the community, not like a translation — with no API key required.**

TransCreate Copilot is an open-source writing companion for cross-language, cross-cultural posting. Paste a draft in your own language, choose a tone, and get three variants rebuilt for the platform you are actually posting on. Select a foreign post and decode its vibe, subtext, slang, and reply angles before you answer.

It is built for the places where translationese gets punished: Reddit, X, and Product Hunt.

### What it does

- **Three variants, not one translation.** Each result keeps your intent but changes the delivery: hook, structure, level of formality, and what to leave out.
- **Cultural warnings.** See which line could read as a hard sell, a launch announcement, or an off-tone reply before you post.
- **AI-cliché detection.** Flags phrases such as “thrilled to announce”, “game-changer”, and “seamless” that make a post sound generated.
- **Vibe Check.** Select text on a supported site and click **Read the vibe** to get the tone, subtext, slang explanations, and reply angles.
- **Persona and native language.** Save a short bio and your language so the output sounds like you, not a generic assistant.
- **Keyboard friendly.** Open the drawer with `Alt+Shift+T` or the floating button.

### Zero-key by default

You do not need an account, a subscription, or an API key to start:

1. **Chrome built-in AI** — when your Chrome build and device support the on-device model, generation happens locally with no network request from the extension.
2. **Zero-key prompt bridge** — if on-device AI is unavailable, the extension assembles a complete prompt locally, copies it, and opens your chosen web AI (ChatGPT, Gemini, Claude, or DeepSeek). Paste and send there.
3. **Local Ollama** — optional. Point the extension at your own Ollama server on `localhost` and use a model you already run.
4. **Your own OpenAI-compatible API** — optional BYOK. Save a base URL, model, and key for OpenAI, OpenRouter, Groq, a self-hosted gateway, or another compatible endpoint.

The extension routes through these engines in order and falls back instead of dead-ending on a missing key.

### Privacy by design

- No TransCreate account and no TransCreate server.
- No analytics, tracking, ads, or data sale.
- Settings stay in `chrome.storage.local` on your device. An optional API key is used only to call the endpoint you saved.
- Page text is processed only when you explicitly trigger an action, and only through the engine you chose.
- Content scripts run only on Reddit, X (including twitter.com), and Product Hunt.

Read the full policy: https://github.com/WJDdidi-1/transcreate-copilot/blob/main/PRIVACY.md

### Good to know

- Chrome / Chromium only.
- Chrome built-in AI availability depends on your Chrome version and device; the extension shows the status and falls back when it is unavailable.
- Ollama must already be running with a model installed.
- Platform rules are practical defaults, not a live copy of every community's sidebar. Always read the specific community rules before posting.
- The tool improves expression and flags cultural risk. It does not fact-check claims or guarantee that a post will be accepted.

Open source under the MIT license:
https://github.com/WJDdidi-1/transcreate-copilot

## Category suggestion

Primary: **Productivity**  
Secondary: **Social & Communication**

## Language

English (United States)

## Keyword / tag suggestions (5)

1. transcreation
2. cross-cultural writing
3. Reddit posts
4. Product Hunt launch
5. X posts

## Support and homepage

- Support / issues: https://github.com/WJDdidi-1/transcreate-copilot/issues
- Homepage: https://github.com/WJDdidi-1/transcreate-copilot
- Privacy policy: https://github.com/WJDdidi-1/transcreate-copilot/blob/main/PRIVACY.md
