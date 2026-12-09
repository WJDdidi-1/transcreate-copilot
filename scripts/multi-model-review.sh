#!/usr/bin/env bash
# Low-cost cross-model review gate for TransCreate Copilot.
#
# Order is mandatory:
#   1. zero-cost static gate: tsc typecheck, vitest, de-AI blacklist scan
#   2. quota-aware review routing (T2 copy review via @transcreate/quota-router)
#   3. prepare the Antigravity Pro review handoff, or stop at local-static-fallback
#
# Exit codes:
#   0  zero-cost gate passed and Antigravity Pro review handoff is ready
#   1  zero-cost gate failed (typecheck, tests, or de-AI scan)
#   2  setup/tooling error (missing build) — fix the environment
#   3  quota pressure: local-static-fallback, no Antigravity Pro review spend
#
# Non-interactive: no prompts, no TTY requirement. Safe for CI and Orca workers.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ $# -gt 0 ]]; then
  SCAN_TARGETS=("$@")
else
  SCAN_TARGETS=("campaigns")
fi

step() {
  printf '\n== %s ==\n' "$1"
}

fail_gate() {
  printf '\nREVIEW GATE: BLOCK (zero-cost gate failed: %s)\n' "$1" >&2
  exit 1
}

step "Zero-cost gate 1/3: TypeScript typecheck"
pnpm -r typecheck || fail_gate "typecheck"

step "Zero-cost gate 2/3: Vitest"
pnpm -r test || fail_gate "tests"

step "Zero-cost gate 3/3: de-AI blacklist scan"
pnpm --silent --filter @transcreate/core build || fail_gate "core build for de-AI scan"
node scripts/deai-scan.mjs "${SCAN_TARGETS[@]}" || fail_gate "de-AI blacklist scan"

printf '\nZero-cost gate: PASS\n'

step "Quota-aware review routing (T2_CREATIVE_REVIEW)"
pnpm --silent --filter @transcreate/quota-router build || {
  echo "REVIEW GATE: ERROR cannot build @transcreate/quota-router" >&2
  exit 2
}

set +e
GATE_JSON="$(node packages/quota-router/dist/cli.js gate --json)"
GATE_CODE=$?
set -e

if [[ "$GATE_CODE" -eq 3 ]]; then
  printf '%s\n' "$GATE_JSON"
  printf '\nREVIEW GATE: local-static-fallback (quota pressure)\n'
  printf 'Antigravity Pro is at or above 70%% on 5h or weekly, so the non-blocking LLM review is skipped.\n'
  printf 'Use the local rule engine and static de-AI scan above; save Pro quota for the owner.\n'
  exit 3
fi

if [[ "$GATE_CODE" -ne 0 ]]; then
  printf '%s\n' "$GATE_JSON" >&2
  echo "REVIEW GATE: ERROR quota-router gate failed with exit $GATE_CODE" >&2
  exit 2
fi

printf '%s\n' "$GATE_JSON"

if git rev-parse --verify --quiet origin/main >/dev/null; then
  REVIEW_BASE="${REVIEW_BASE:-origin/main}"
elif git rev-parse --verify --quiet HEAD~1 >/dev/null; then
  REVIEW_BASE="${REVIEW_BASE:-HEAD~1}"
else
  REVIEW_BASE="${REVIEW_BASE:-HEAD}"
fi

DIFF_STAT="$(git diff --stat "${REVIEW_BASE}...HEAD" 2>/dev/null || git diff --stat "${REVIEW_BASE}" 2>/dev/null || true)"
if [[ -z "$DIFF_STAT" ]]; then
  DIFF_STAT="(no committed diff against ${REVIEW_BASE}; review the working tree)"
fi

mkdir -p .orca
REVIEW_PROMPT=".orca/review-prompt.md"
cat > "$REVIEW_PROMPT" <<EOF
# TransCreate review request

You are TransCreate-Reviewer running on Antigravity Pro. Review the diff, not the whole repo.

Base: ${REVIEW_BASE}

## Budget (hard)

- Reply with at most 200 words. No preamble, no praise, no summary of the code.
- First line is exactly \`PASS\` or \`BLOCK\`.
- Then only line-level suggestions: \`path:line — issue — concrete fix\`.
- If BLOCK, list at most 5 blocking items, highest severity first.
- Do not run the test suite again; the zero-cost gate already passed.

## Review focus

1. Security: secrets, injection, unsafe shell interpolation, credential handling.
2. Architecture: quota-policy correctness, browser-safe core, dependency direction.
3. Cross-cultural copy: translationese, invented facts, platform-rule violations.

## Diff stat

\`\`\`
${DIFF_STAT}
\`\`\`

## Commands

- Full diff: \`git diff ${REVIEW_BASE}...HEAD\`
- Working tree: \`git status --short && git diff\`
EOF

printf '\nREVIEW GATE: handoff ready -> antigravity-pro\n'
printf 'Review brief: %s\n' "$REVIEW_PROMPT"
printf '\nExact next action:\n'
printf '  orca agent launch --agent antigravity --worktree active --prompt "$(cat %s)" --json\n' "$REVIEW_PROMPT"
printf '\nAfter a PASS line: ./scripts/auto-merge.sh <feat-or-fix-branch> "PR title"\n'
exit 0
