> **ARCHIVED:** this file describes the retired Chrome extension in `archive/extension`. It is historical material, not the active Skill/MCP server deliverable.

# Permissions, single purpose, and data use

This document is the review-ready answer sheet for the Chrome Web Store dashboard. It describes the
shipped Manifest V3 package in `apps/extension/.output/chrome-mv3/`. Do not claim permissions or
features that are not listed here.

## Single purpose

TransCreate Copilot helps a user rewrite a draft into natural, community-native writing for Reddit,
X, or Product Hunt — in place, without leaving the page — and decodes the tone of selected
foreign-language posts. Generation runs through silent background engines: a user-supplied
OpenAI-compatible endpoint, local Ollama, Chrome's built-in AI, or an offline ONNX model. The
extension never opens a web-AI chat tab.

## Permission justifications

### `storage`

**Why:** Saves the user's extension settings — saved API profiles (base URL/model/optional key),
the local Ollama base URL/model, the offline model id, UI/native/output languages, persona bio, the
in-place shortcut, and text triggers — in `chrome.storage.local`.

**Why it is minimal:** The extension has no account, no project server, and no cloud sync. This is
local key/value storage only. Content scripts receive a redacted public settings object
(`hasApiKey`), never the key itself.

**What breaks without it:** The extension cannot remember any choice between popup, options page,
and in-page rewrite bar. A user's optional BYOK configuration could not be persisted.

### `activeTab`

**Why:** The toolbar action and the `Alt+Shift+T` command act on the tab the user is currently
viewing. `activeTab` grants temporary, user-gesture-scoped access to that tab so the background
worker can send the single “toggle drawer” message to it.

**Why it is minimal:** It is narrower than the broad `tabs` permission and is granted only after an
explicit user action. The extension does not request `tabs` and does not read tab URLs, titles, or
history; it only asks Chrome for the active tab ID so it can send the toggle message.

**What breaks without it:** The keyboard shortcut can no longer rely on active-tab access. Keeping
the same behavior would require requesting the broader `tabs` permission, which the extension
deliberately avoids.

### `offscreen`

**Why:** The fourth generation engine runs an ONNX model with `@huggingface/transformers`. A
Manifest V3 service worker has no DOM, no WebGPU adapter, and no WASM execution context, so the
model must run in a hidden extension document. The offscreen document is created lazily on the
first local rewrite or model download.

**Why it is minimal:** The permission exposes no page data. The document runs only extension code
and communicates with the background worker over `chrome.runtime` messages. It is never injected
into a web page.

**What breaks without it:** The offline model fallback disappears. The other three engines
(custom API, Ollama, Chrome built-in AI) continue to work.

### `https://*/*` host permission

**Why:** A custom OpenAI-compatible endpoint, or an HTTPS Ollama host, can live on any domain the
user chooses (OpenAI, OpenRouter, Groq, a self-hosted gateway, a private HTTPS host). The manifest
cannot know those domains in advance. The background service worker sends requests only to the base
URL saved by the user.

**Why it is minimal:** This permission grants network access only; it does **not** run content
scripts or read page DOM on those origins. Content-script injection is separately limited to the
four site matches below. The alternative — runtime optional host permissions — would add a
per-endpoint browser prompt and a more complex failure path without reducing the set of origins the
user can intentionally choose.

**What breaks without it:** All HTTPS BYOK endpoints and HTTPS Ollama hosts fail with a permission
error.

### Model CDN hosts

`https://huggingface.co/*`, `https://cdn-lfs.huggingface.co/*`, and
`https://cdn-lfs-us-1.huggingface.co/*` are listed because the local model downloads its ONNX
weights and tokenizer/config files from Hugging Face the first time it runs. The files are cached
by the browser afterwards and later rewrites make no request.

They are technically subsets of the existing `https://*/*` grant, but they are listed explicitly so
reviewers and users can see the model-download intent without reading the code. Chrome de-duplicates
overlapping host permissions at runtime.

**What breaks without them:** The one-time local-model download fails; the other three engines are
unaffected.

### `http://localhost/*` host permission

**Why:** Ollama's default OpenAI-compatible API listens on `http://localhost:11434`. The extension
lists installed models and sends generation requests to the local daemon when the user selects
Ollama.

**Why it is minimal:** It covers loopback only. Requests stay on the user's computer. The extension
does not scan the network or contact other local services.

**What breaks without it:** Local Ollama model discovery and generation fail, removing the local
zero-key engine.

### `http://127.0.0.1/*` host permission

**Why:** Some Ollama installations and proxy configurations bind to the numeric loopback address
instead of the `localhost` hostname. Both spellings resolve to the same local machine but are
different origins for permission purposes.

**Why it is minimal:** Like the `localhost` entry, it is loopback-only and is used only for the
user's own Ollama server.

**What breaks without it:** Ollama configured at `http://127.0.0.1:11434` cannot be reached, even
though it is the same local daemon.

### Content-script match: `*://*.reddit.com/*`, `*://*.x.com/*`, `*://*.twitter.com/*`, `*://*.producthunt.com/*`

**Why:** These are the three communities the product supports (X has both the `x.com` and legacy
`twitter.com` hostnames). The content script provides the in-place trigger/shortcut engine, the
selection “Read the vibe” action, and the transcreation drawer.

**Why it is minimal:** The match is scoped to those hosts and their subdomains. The script reads the
focused field or selected text only to perform a user-triggered action, places its own Shadow DOM
UI, and inserts or copies a result on request. It does not run on other sites.

**What breaks without it:** No in-page rewriting, vibe check, or drawer on those communities.

### Extension CSP: `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`

**Why:** `onnxruntime-web` compiles and instantiates WebAssembly inside the extension's own
offscreen page. Manifest V3's default extension CSP blocks `WebAssembly.instantiate` without
`wasm-unsafe-eval`.

**Why it is minimal:** The directive applies only to extension pages (`extension_pages`). It does
not allow remote scripts, `eval` of strings, or weaker CSP on supported websites. All WASM files
ship inside the package.

**What breaks without it:** The local ONNX model cannot initialize; the first three engines still
work.

### `web_accessible_resources`

**Current package: none declared.** The extension does not expose any file to web pages. The
Tailwind/global stylesheet is bundled into the content script and injected as an inline `<style>`
inside the extension's Shadow DOM, so the host page cannot read it. The ONNX WASM assets are loaded
only by the extension's own offscreen page, not by pages.

**Why it is minimal:** Exposing files through `web_accessible_resources` makes them fetchable by any
page that knows the extension ID, which increases the fingerprinting surface. Omitting the entry is
the more private choice.

### Permissions deliberately not requested

No `tabs`, `webRequest`, `webRequestBlocking`, `cookies`, `history`, `scripting`, `downloads`,
`clipboardRead`, `clipboardWrite`, `notifications`, `management`, or `<all_urls>` content-script
access. The extension does not need them for its single purpose.

## Remote code statement

**No remote code is used.** All JavaScript, CSS, icons, ONNX Runtime WASM, and other executable
assets ship inside the extension package. The extension does not load scripts, modules, or
stylesheets from a remote server, does not use `eval` or `new Function`, and does not inject remote
`<script>` tags.

The local model is different from code: Hugging Face serves **model weights and configuration data**
(ONNX tensors, tokenizer JSON) that the bundled runtime reads as data. Those files are not scripts
and are never executed as JavaScript. They are requested once, cached by the browser, and reused
offline. AI model output is treated as data (parsed JSON or displayed text), never executed.

## Data-use disclosure mapping

The project operates no server and receives no user data. The extension transmits user text to an
AI service **only when the user explicitly triggers a rewrite, vibe check, generation, or connection
test**, and only to the engine that handles that request.

| Chrome Web Store category | Collected by the developer? | What actually happens |
| --- | --- | --- |
| Personally identifiable information | No | No account, name, email, or identifier is requested or sent to the project. |
| Health information | No | Not requested, collected, or inferred. |
| Financial and payment information | No | No payments, card data, or financial records. The extension is free and open source. |
| Authentication information | No | An optional API key is stored locally in `chrome.storage.local` and sent only to the endpoint the user configured. The developer never receives it. |
| Personal communications | No | A draft or selected post can contain personal communications. It is transmitted only on an explicit action to the user's chosen engine; the developer receives and retains nothing. |
| Location | No | No geolocation or IP-based location is requested or stored. |
| Web history | No | No browsing history, tab list, or visited-URL log is read or transmitted. Content scripts run only on the four declared site matches. |
| User activity | No | No clicks, keystrokes, mouse movements, or analytics events are recorded. Trigger tokens and shortcuts are matched in page memory and are not logged. |
| Website content | No developer collection | The focused draft or selected text is processed only after an explicit action (trigger, shortcut, micro icon, vibe check, generation, or connection test). The developer does not receive, log, or retain it. |

### Transmission summary

- **Trigger:** explicit user action only (trigger token + space/Enter, in-page shortcut, micro icon,
  Read the vibe, Generate, Test connection).
- **Content:** the focused draft or selected text, plus settings needed for the request (target
  platform, source/target language, tone, optional persona/context).
- **Recipients:** the user's configured OpenAI-compatible endpoint, the user's local Ollama server,
  Chrome's on-device AI, or the local ONNX model. The only non-AI network request is the one-time
  model download from Hugging Face.
- **Developer receipt:** none.
- **Extension retention:** none. Generated results live in page memory; settings stay in
  `chrome.storage.local` until cleared; model weights live in the browser's HTTP cache.
- **Sale or sharing:** none.
- **Use for creditworthiness or lending:** none.

## Reviewer quick map

| Claim | Code path |
| --- | --- |
| Settings and optional key are local only | `apps/extension/lib/settings.ts` (`chrome.storage.local`, `SETTINGS_STORAGE_KEY`) |
| Content scripts only on four sites | `apps/extension/entrypoints/content.tsx` (`matches`) |
| No tab jumps or web-AI bridge | `apps/extension/lib/inline-controller.ts`, `components/InlineOverlay.tsx` |
| In-page replacement and events | `apps/extension/lib/insert.ts` |
| Fixed engine order and fall-through | `apps/extension/lib/engine-router.ts`, `lib/engines.ts` |
| Offscreen local model | `apps/extension/entrypoints/offscreen/main.ts`, `lib/offscreen.ts` |
| ONNX WASM assets and CSP | `apps/extension/scripts/copy-onnx-assets.mjs`, `wxt.config.ts` |
| Chrome built-in AI on-device path | `packages/core/src/client/browserAi.ts` |
| Ollama localhost path | `packages/core/src/client/ollama.ts` |
| Custom OpenAI-compatible path | `packages/core/src/client/llm.ts` |
| Manifest permissions and icons | `apps/extension/wxt.config.ts`, built `manifest.json` |
