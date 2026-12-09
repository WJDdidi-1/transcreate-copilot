# Permissions, single purpose, and data use

This document is the review-ready answer sheet for the Chrome Web Store dashboard. It describes the
shipped Manifest V3 package in `apps/extension/.output/chrome-mv3/`. Do not claim permissions or
features that are not listed here.

## Single purpose

TransCreate Copilot helps a user rewrite a draft into community-native writing for Reddit, X, or
Product Hunt and decode the tone of selected foreign-language posts, using an AI engine the user
chooses.

## Permission justifications

### `storage`

**Why:** Saves the user's extension settings — engine mode, native language, persona bio, the
selected web AI, the custom API base URL/model/optional key, and the local Ollama base URL/model —
in `chrome.storage.local`.

**Why it is minimal:** The extension has no account, no project server, and no cloud sync. This is
local key/value storage only. Content scripts receive a redacted public settings object
(`hasApiKey`), never the key itself.

**What breaks without it:** The extension cannot remember any choice between popup, options page,
and in-page drawer. Every generation would fall back to defaults, and a user's optional BYOK
configuration could not be persisted.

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
error. Local Ollama over plain HTTP would still work, but the “Custom API” mode and remote Ollama
would not.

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

### Content-script match: `*://*.reddit.com/*`

**Why:** Reddit is one of the three communities the product supports. The content script adds the
selection “Read the vibe” action and the transcreation drawer to Reddit pages.

**Why it is minimal:** The match is scoped to Reddit hosts and its subdomains. The script uses the
page only to read the text the user selects, place its own Shadow DOM UI, and insert or copy a
result on request. It does not run on other sites.

**What breaks without it:** No in-page UI or vibe check on Reddit.

### Content-script match: `*://*.x.com/*`

**Why:** X is a supported community; the in-page drawer and vibe check are available on X posts and
composers.

**Why it is minimal:** Scoped to X hosts and subdomains only.

**What breaks without it:** No in-page UI or vibe check on X.

### Content-script match: `*://*.twitter.com/*`

**Why:** `twitter.com` still redirects to and is used alongside `x.com`. Supporting both hostnames
keeps the extension working for users who follow older links.

**Why it is minimal:** The same single X/Twitter content script, scoped to the legacy hostname.

**What breaks without it:** The extension would not appear for users on `twitter.com` URLs.

### Content-script match: `*://*.producthunt.com/*`

**Why:** Product Hunt is the third supported community and has its own maker-voice rules.

**Why it is minimal:** Scoped to Product Hunt hosts and subdomains only.

**What breaks without it:** No in-page UI or vibe check on Product Hunt.

### `web_accessible_resources` CSS

**Current package: none declared.** The current build does not expose any file to web pages. The
Tailwind/global stylesheet is bundled into the content script and injected as an inline `<style>`
inside the extension's Shadow DOM, so the host page cannot read it and no
`web_accessible_resources` entry is needed.

**Why it is minimal:** Exposing files through `web_accessible_resources` makes them fetchable by any
page that knows the extension ID, which increases the fingerprinting surface. Omitting the entry is
the more private choice.

**What breaks without it:** Nothing in the current package. If a future build emits a separate
content-script CSS file loaded with a `<link>` from the extension origin, that file would need an
entry such as:

```json
{
  "resources": ["content-scripts/content.css"],
  "matches": [
    "*://*.reddit.com/*",
    "*://*.x.com/*",
    "*://*.twitter.com/*",
    "*://*.producthunt.com/*"
  ]
}
```

Without that future entry, the in-page UI would render unstyled. It is intentionally absent today.

### Permissions deliberately not requested

No `tabs`, `webRequest`, `webRequestBlocking`, `cookies`, `history`, `scripting`, `downloads`,
`clipboardRead`, `clipboardWrite`, `notifications`, `management`, or `<all_urls>` content-script
access. The extension does not need them for its single purpose.

## Remote code statement

**No remote code is used.** All JavaScript, CSS, icons, and other assets ship inside the extension
package. The extension does not load scripts, modules, WebAssembly, or stylesheets from a remote
server, does not use `eval` or `new Function`, and does not inject remote `<script>` tags. AI model
output is treated as data (parsed JSON or displayed text), never executed as code. Network requests
to an AI endpoint carry prompts and return model output; they do not fetch executable code.

## Data-use disclosure mapping

The project operates no server and receives no user data. The extension does transmit user-selected
text to an AI service **only when the user explicitly triggers an action**, and only to the service
the user chose. Use this table when completing the Chrome Web Store “Data usage” form and reviewer
notes.

| Chrome Web Store category | Collected by the developer? | What actually happens |
| --- | --- | --- |
| Personally identifiable information | No | No account, name, email, or identifier is requested or sent to the project. |
| Health information | No | Not requested, collected, or inferred. |
| Financial and payment information | No | No payments, card data, or financial records. The extension is free and open source. |
| Authentication information | No | An optional API key is stored locally in `chrome.storage.local` and sent only to the endpoint the user configured. The developer never receives it. |
| Personal communications | No | A draft or selected post can contain personal communications. It is transmitted only on an explicit action to the user's chosen AI service; the developer receives and retains nothing. |
| Location | No | No geolocation or IP-based location is requested or stored. |
| Web history | No | No browsing history, tab list, or visited-URL log is read or transmitted. Content scripts run only on the four declared site matches. |
| User activity | No | No clicks, keystrokes, mouse movements, or analytics events are recorded. |
| Website content | No developer collection | The user-selected text is sent to the chosen AI service only after an explicit action (vibe check, generation, bridge, or connection test). The developer does not receive, log, or retain it. |

### Transmission summary

- **Trigger:** explicit user action only.
- **Content:** user-selected or user-typed text, plus the settings needed for the request (target
  platform, native language, tone, optional persona/context).
- **Recipients:** Chrome's on-device AI (no network), the user's local Ollama server, the user's
  configured OpenAI-compatible endpoint, or the third-party web AI the user opens and pastes into.
- **Developer receipt:** none.
- **Extension retention:** none; generated results stay in page memory until the page is closed or
  reloaded, and settings stay in local extension storage until cleared or uninstalled.
- **Sale or sharing:** none.
- **Use for creditworthiness or lending:** none.

## Reviewer quick map

| Claim | Code path |
| --- | --- |
| Settings and optional key are local only | `apps/extension/lib/settings.ts` (`chrome.storage.local`, `SETTINGS_STORAGE_KEY`) |
| Content scripts only on four sites | `apps/extension/entrypoints/content.tsx` (`matches`) |
| Engine order and fallback | `apps/extension/lib/engines.ts` |
| Built-in AI on-device path | `packages/core/src/client/browserAi.ts` |
| Ollama localhost path | `packages/core/src/client/ollama.ts` |
| Custom OpenAI-compatible path | `packages/core/src/client/llm.ts` |
| Clipboard only on explicit action | `apps/extension/lib/clipboard.ts`, `components/ContentApp.tsx` |
| Manifest permissions and icons | `apps/extension/wxt.config.ts`, built `manifest.json` |
