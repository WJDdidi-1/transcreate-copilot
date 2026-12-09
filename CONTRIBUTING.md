# Contributing to TransCreate Copilot

Thanks for helping make cross-cultural writing less robotic. This repository is a pnpm
workspace with three deliverables:

- `packages/core` — the pure TypeScript transcreation engine (`@transcreate/core`).
- `packages/skill` — the open-source Agent Skill for local coding agents.
- `apps/extension` — the Chrome Manifest V3 extension built with WXT.

## Setup

Requirements: Node.js 22.12+ and pnpm 11+ (the repo pins the pnpm version in
`package.json`).

```bash
git clone https://github.com/your-org/transcreate-copilot.git
cd transcreate-copilot
pnpm install
```

No API key is needed to develop or test. The extension is BYOK and reads its key from
`chrome.storage.local`; tests mock `fetch` entirely.

## Develop

```bash
pnpm -r typecheck        # strict TypeScript across every package
pnpm -r test             # Vitest for @transcreate/core
pnpm -r build            # builds core, then the extension
pnpm dev:extension       # WXT dev server with HMR
```

For the extension, load `apps/extension/.output/chrome-mv3` via
`chrome://extensions` → Developer mode → **Load unpacked** after running a build.

### `@transcreate/core` constraints

`packages/core` must stay platform-neutral: no `fs`, `path`, `node:*`, or any other
Node-only import. It is bundled into the browser extension unchanged, so use native
`fetch`, `AbortController`, and standard Web APIs only. If you need a Node API in a test,
inject a fake instead of importing one.

### Style

- TypeScript strict mode, no `any` in public APIs.
- New platform rules need a zod schema-validated entry and at least one resolver test.
- Prompt changes should keep the strict JSON contract and the anti-AI blacklist.
- UI changes should preserve keyboard access, loading states, and readable errors.

## Tests

Run the full gate before opening a PR:

```bash
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

Add tests for behavior, not snapshots. For the LLM client, cover success, HTTP errors,
timeouts, malformed JSON, and schema mismatches with a mocked `fetch`.

## Pull requests

- Keep commits focused and describe the user-visible change.
- Do not commit secrets, `node_modules`, `dist`, `.output`, `.wxt`, or coverage output.
- Update the English and Chinese READMEs together when behavior or setup changes.
- CI must be green; reviewers may ask for a platform rule or prompt to include a
  regression test.

## License

By contributing you agree that your contributions are licensed under the MIT License.
