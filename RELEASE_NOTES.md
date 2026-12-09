# TransCreate Copilot v0.1.0

First public tag. The zero-key Chrome extension, the platform rule library, and the agent skill are
the user-facing surface. The repository also ships the quota-aware engineering layer used to build
and review it.

## Included

- **Chrome MV3 extension** (`apps/extension`): in-page transcreation and vibe check on Reddit, X,
  and Product Hunt. Works with no API key via Chrome built-in AI, local Ollama, or a copyable super
  prompt.
- **Core engine** (`@transcreate/core`): platform rules as data, prompt pipeline, strict JSON
  validation, and browser-safe clients.
- **Agent Skill** (`packages/skill/transcreate-social`): SKILL.md plus Reddit, X, Product Hunt,
  anti-AI, and writing-voice references.
- **Quota router** (`@transcreate/quota-router`): OpenCode Go builder, Antigravity Pro review gate,
  ZCode weekly-protected emergency pool, local static fallback, append-only usage log.
- **Growth agent** (`@transcreate/growth-agent`): launch campaign files and dry-run-first
  X / Reddit / Dev.to / GitHub feedback connectors.
- **Workflow** (`.orca/WORKFLOW.md`): zero-cost gate, quota-aware review, squash merge, and the
  reviewer budget rules.

## Install the extension

1. Download and unzip the release asset `transcreate-copilot-chrome-mv3.zip`.
2. Open `chrome://extensions`, enable Developer mode.
3. Choose "Load unpacked" and select the unzipped folder.

## Verify

```sh
pnpm install
pnpm -r typecheck && pnpm -r test && pnpm -r build
pnpm quota:check
```

## Known limits

- Three platforms, not every community.
- Model output still needs a human read; the rule library is the reliable part.
- Growth posting connectors are untested against live accounts and default to `DRY_RUN=true`.
- No usage metrics are claimed because none have been collected.
