# Archived: TransCreate Chrome extension (v0.1)

This directory is the archived Chrome Manifest V3 extension. It is kept for history and is
**not an active deliverable**. It is no longer part of the pnpm workspace, so `pnpm install`,
`pnpm -r typecheck`, `pnpm -r test`, and `pnpm -r build` do not touch it.

## Why it was archived

- **Heavy on-device model.** The offline fallback shipped an ONNX runtime plus a downloaded
  transformer model. The built extension was roughly 43 MB, and the repository working tree grew
  past 150 MB with generated model assets. That is a hostile first-run cost for a writing tool.
- **Poor UX.** In-page rewriting competed with each host site's editor, required a content script
  on four domains, and could not reliably reach every composer. The result was a fragile product
  surface for a rules engine that is fundamentally simple.
- **Wrong dependency direction.** The valuable part is the deterministic cross-cultural rule set
  and the agent workflow, not a browser bundle. An agent host already has a model; shipping another
  one locally duplicated cost and quality problems.

## What replaced it

The active project is:

- `packages/core` — the deterministic cross-cultural rules engine.
- `packages/mcp-server` — a stdio MCP server that exposes the rules as tools. It calls **no**
  external LLM API; the host agent supplies the model.
- `packages/skill/transcreate-social` — the Agent Skill that drives a mandatory
  generate → audit → fix → re-audit loop.

## Can it still be built?

The source is intact. It has no workspace link or lockfile entry today, so building it requires
re-adding it to the workspace and installing its old dependencies (WXT, React, Tailwind,
`@huggingface/transformers`, ONNX runtime). Treat any such revival as a new project, not a
supported path.
