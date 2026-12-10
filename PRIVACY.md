# TransCreate Copilot Privacy Policy

**Effective date:** December 10, 2026
**Applies to:** the TransCreate Copilot Chrome extension (Manifest V3) and the source code in the
[transcreate-copilot](https://github.com/WJDdidi-1/transcreate-copilot) repository.

TransCreate Copilot is an open-source writing tool. This policy explains, in plain language, what
the extension does with your data. The short version: **the project runs no server, has no
accounts, and does not collect, track, sell, or share your data.** Everything the extension saves
stays in your own browser.

## 1. Who we are

TransCreate Copilot is a community open-source project, not a company. There is no TransCreate
account system and no TransCreate backend. The extension is distributed through the Chrome Web
Store and built from the public repository above.

For privacy questions or requests, open an issue at
<https://github.com/WJDdidi-1/transcreate-copilot/issues>. Please do not include API keys, private
drafts, or other sensitive material in a public issue.

## 2. What we do not collect

The project does **not** operate a server that receives your data. The extension has no analytics,
telemetry, crash reporting, advertising, fingerprinting, or tracking pixels. It does not create a
user profile, does not use cookies for tracking, and does not sell or rent data to anyone.

Specifically, the extension does not collect or transmit to the project:

- your browsing history or the list of sites you visit;
- keystrokes, mouse movements, or form activity;
- page content, posts, or messages you did not explicitly submit to an action;
- your identity, email address, account credentials, or contacts;
- location data, device identifiers, or advertising identifiers.

## 3. What is stored on your device

The extension stores its settings in `chrome.storage.local`, which belongs to your browser profile.
The stored object may contain:

- the API base URL, model name, and optional API key for a custom OpenAI-compatible endpoint;
- the local Ollama base URL and model name;
- the local model id used by the offline engine;
- your interface/native/output languages, persona/bio text, in-place shortcut, and text triggers.

These values are used only to make the extension work the way you configured it. The optional API
key is used only to authenticate requests to the endpoint **you** entered. It is never sent to the
project or to any endpoint you did not configure.

Chrome extension storage is not encrypted at rest; anyone who can access your browser profile or
your device can read the saved settings, including the optional key. Use a limited-scope key if you
choose to save one, and remove it in the extension settings when you no longer need it.

**Retention and deletion:** settings remain in `chrome.storage.local` until you clear the
extension's data, remove the key in settings, or uninstall the extension. Uninstalling the extension
or clearing its site/extension data removes the stored settings. The project keeps no copy because
it never receives one.

## 4. When text leaves your browser

The extension only processes page text or drafts when **you explicitly trigger an action**:

- typing a text trigger such as `/tc ` at the end of a draft, pressing your in-place shortcut
  (`Alt+T` by default), or clicking the micro ✦ icon;
- selecting text and clicking **Read the vibe**;
- opening the drawer and clicking **Generate 3 variants**;
- clicking **Copy**, **Insert**, **Test connection**, or scanning for local Ollama models.

A trigger or shortcut is an explicit action: the draft in that field is read only to perform the
rewrite you asked for. Nothing is sent while you type, and nothing is read from other fields.

Content scripts run only on Reddit, X (including twitter.com), and Product Hunt. They do not read
or modify other websites. On those sites the content script reads the current text selection so it
can show the **Read the vibe** button; selecting text alone does not send it anywhere. The text is
transmitted only after you click the action. The extension does not monitor or upload your general
browsing.

Depending on the engine you selected, the text you submitted (plus the settings needed for the
request, such as target platform, native language, tone, and an optional persona/context snippet)
is sent to:

The silent router tries these engines in this exact order, and the first one that succeeds produces
the result:

1. **Your own OpenAI-compatible endpoint** — the API base URL and key you saved. That provider
   processes the request under its own privacy policy and terms. Examples include OpenAI,
   OpenRouter, Groq, or a self-hosted gateway; the project does not control those services.
2. **Your local Ollama server** — normally `http://localhost:11434` or `http://127.0.0.1:11434` on
   your own computer. The request stays on your machine unless you deliberately configure a remote
   Ollama host.
3. **Chrome's built-in on-device AI** — processed locally by your browser. No network request is
   made by the extension. Chrome itself may download model components as part of normal browser
   operation, under Google's terms.
4. **The offline ONNX model** — `@huggingface/transformers` runs in an extension offscreen document.
   The first use downloads model weights (for example
   `onnx-community/Qwen2.5-1.5B-Instruct`) from `huggingface.co` and stores them in the browser
   cache. After that the model runs entirely on your device; later rewrites make no network request.
   The project receives nothing from the download.

No engine opens ChatGPT, Gemini, Claude, DeepSeek, or any other tab. The extension never navigates
away from the page to generate.

The extension does not persist request or response content to storage. Generated results live in
the page's memory until you close or reload the page. The project never receives them.

## 5. Clipboard

The extension writes to the clipboard only when you explicitly click a copy action, or when
**Insert** cannot find an editable field and falls back to copying. In-place rewriting does not use
the clipboard: it dispatches DOM input events and a synthetic paste event inside the focused field.
The extension does not read clipboard contents in the background and does not request the
`clipboardRead` or `clipboardWrite` permission.

## 6. Permissions and why they exist

- **`storage`** — saves the settings described in section 3 in `chrome.storage.local`.
- **`activeTab`** — lets the toolbar action and the `Alt+Shift+T` shortcut act on the tab you are
  currently viewing, only after your explicit action, without requesting the broad `tabs`
  permission.
- **`offscreen`** — lets the extension run the local ONNX model in a hidden extension document,
  because a Manifest V3 service worker has no DOM, WebGPU, or WASM execution context.
- **`https://*/*` host permission** — lets the background worker reach an arbitrary HTTPS
  OpenAI-compatible endpoint or HTTPS Ollama host that **you** saved. It does not run content
  scripts on those sites and does not read their pages.
- **`https://huggingface.co/*`, `https://cdn-lfs.huggingface.co/*`, and
  `https://cdn-lfs-us-1.huggingface.co/*` host permissions** — required for the one-time download
  of the local model's files. They are subsets of the existing HTTPS grant but are listed
  explicitly so store reviewers can see the model-CDN intent.
- **`http://localhost/*` and `http://127.0.0.1/*` host permissions** — let the extension reach a
  local Ollama server on the default loopback addresses.
- **Content-script matches** for `*://*.reddit.com/*`, `*://*.x.com/*`, `*://*.twitter.com/*`, and
  `*://*.producthunt.com/*` — the only sites where the in-place engine, vibe-check button, and
  drawer appear. Without these matches, the extension could not show its UI on those communities.
- **CSP `wasm-unsafe-eval` for extension pages** — onnxruntime-web instantiates WebAssembly inside
  the extension's own offscreen page. The directive is scoped to `script-src` for extension pages;
  it does not allow remote code, `eval` of page content, or injection into web pages.
- **Web accessible resources** — the current build exposes none. The stylesheet is bundled and
  injected directly into the extension's Shadow DOM, so no CSS file is made readable by web pages.
  If a future build emits a separate content-script CSS file, it would need a
  `web_accessible_resources` entry restricted to those four site matches; otherwise the in-page UI
  would load without styles. Omitting the entry today is the more private option.

## 7. Third parties

The project does not share data with third parties because it does not receive data. When you
choose to use a third-party AI provider, that provider is the recipient of the text you submit and
handles it under its own policy. Review the policy of any endpoint you configure and of Hugging Face when you download the local model.
The project has no access to those requests and cannot delete data held by those providers.

The project's public repository and issue tracker are hosted by GitHub. Visiting GitHub or opening
an issue is subject to GitHub's privacy policy.

## 8. Security

Requests to remote AI endpoints are made by the extension's background service worker, not by the
page, so page scripts cannot read your saved key from the request. The key is stored locally as
described above. No method of storage or transmission is perfectly secure; use a revocable,
limited-scope key and keep your browser profile protected.

## 9. Children

The extension is a general-purpose writing tool and is not directed to children under 13. The
project does not knowingly collect personal information from anyone, including children.

## 10. Changes to this policy

This policy may be updated when the extension's behavior or legal requirements change. The effective
date at the top will be revised, and material changes will be noted in the repository's release
notes or commit history. Because the project collects no contact list, we cannot notify users
individually; the current version is always the one published at this URL. Continued use after an
update means you accept the revised policy.

## 11. Machine-readable summary

```yaml
extension: TransCreate Copilot
policy_version: "1.1"
effective_date: "2026-12-10"
developer_collection: none
developer_server: none
accounts: none
analytics: none
tracking: none
advertising: none
sale_or_sharing_of_data: none
local_storage:
  location: chrome.storage.local
  contents:
    - custom API base URL, model, optional API key
    - Ollama base URL and model
    - local ONNX model id
    - interface/native/output languages, persona bio
    - in-place shortcut and text triggers
  purpose: run the user's chosen configuration
  retention: until cleared by the user or extension uninstall
transmission:
  trigger: explicit user action only
  content:
    - user-selected or user-typed text
    - request settings needed for the action
  recipients:
    - user_configured_openai_compatible_endpoint
    - user_configured_local_ollama
    - chrome_builtin_ai_on_device
    - local_onnx_model_after_one_time_huggingface_download
  extension_retention: none
clipboard:
  access: explicit copy action or insert fallback only
permissions:
  api: [storage, activeTab, offscreen]
  host:
    - "https://*/*"
    - "http://localhost/*"
    - "http://127.0.0.1/*"
    - "https://huggingface.co/*"
    - "https://cdn-lfs.huggingface.co/*"
    - "https://cdn-lfs-us-1.huggingface.co/*"
  extension_csp: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"
  content_scripts:
    - "*://*.reddit.com/*"
    - "*://*.x.com/*"
    - "*://*.twitter.com/*"
    - "*://*.producthunt.com/*"
  web_accessible_resources: none
third_parties:
  - name: chosen AI provider
    role: processes submitted text under its own policy
  - name: GitHub
    role: hosts the public repository and issue tracker
contact: "https://github.com/WJDdidi-1/transcreate-copilot/issues"
```

## 12. Contact

Questions, corrections, or deletion questions about data the project might hold (it holds none):
<https://github.com/WJDdidi-1/transcreate-copilot/issues>.
