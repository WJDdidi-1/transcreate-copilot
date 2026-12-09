#!/usr/bin/env bash
# Standardized branch -> verify -> review -> PR -> squash merge flow.
#
# Usage:
#   ./scripts/auto-merge.sh feat/quota-router "Add quota-aware router"
#   REVIEW_VERDICT=PASS ./scripts/auto-merge.sh fix/ci-cache "Fix CI cache key"
#
# Environment:
#   REVIEW_VERDICT=PASS   reviewer returned PASS; merge is allowed after the gate.
#   ALLOW_DIRTY=1         allow starting with uncommitted changes (not recommended).
#   NO_AUTO=1             never use native auto-merge; wait for checks then merge.
#
# Exit codes:
#   0 merged, or PR opened and waiting for a human/reviewer verdict
#   1 bad usage or zero-cost gate failed
#   2 environment/tooling error
#   3 quota pressure (continues with local static fallback)
#   4 PR opened but merge withheld because REVIEW_VERDICT is not PASS

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

fail() {
  printf 'auto-merge: %s\n' "$1" >&2
  exit "${2:-1}"
}

BRANCH="${1:-}"
TITLE="${2:-}"

if [[ -z "$BRANCH" ]]; then
  fail "usage: ./scripts/auto-merge.sh <feat/*|fix/* branch> [PR title]" 1
fi

if [[ ! "$BRANCH" =~ ^(feat|fix)/[a-z0-9][a-z0-9._/-]*$ ]]; then
  fail "branch must match feat/* or fix/* and use lowercase letters, digits, dot, underscore, slash: $BRANCH" 1
fi

command -v gh >/dev/null 2>&1 || fail "GitHub CLI (gh) is not installed" 2
command -v git >/dev/null 2>&1 || fail "git is not installed" 2
gh auth status >/dev/null 2>&1 || fail "gh is not authenticated; run: gh auth login" 2

if [[ -n "$(git status --porcelain)" && "${ALLOW_DIRTY:-0}" != "1" ]]; then
  fail "working tree is dirty; commit first or set ALLOW_DIRTY=1" 1
fi

CURRENT="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$CURRENT" != "$BRANCH" ]]; then
  if [[ "$CURRENT" != "main" ]]; then
    fail "currently on $CURRENT; switch to main or $BRANCH first" 1
  fi
  if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
    git switch "$BRANCH"
  else
    git switch -c "$BRANCH"
  fi
fi

printf '\n== Full verification ==\n'
pnpm -r typecheck || fail "typecheck failed" 1
pnpm -r test || fail "tests failed" 1
pnpm -r build || fail "build failed" 1

printf '\n== Quota-aware review gate ==\n'
set +e
./scripts/multi-model-review.sh
REVIEW_CODE=$?
set -e

MERGE_ALLOWED=0
case "$REVIEW_CODE" in
  0)
    if [[ "${REVIEW_VERDICT:-}" == "PASS" ]]; then
      MERGE_ALLOWED=1
      printf 'Reviewer verdict: PASS (from REVIEW_VERDICT)\n'
    else
      printf '\nReview handoff is ready. Run the printed orca agent launch command.\n'
      printf 'Re-run with REVIEW_VERDICT=PASS (or merge the PR manually) after a PASS line.\n'
    fi
    ;;
  3)
    MERGE_ALLOWED=1
    printf 'Quota pressure: local-static-fallback review accepted; no Antigravity spend.\n'
    ;;
  1)
    fail "zero-cost review gate failed; fix typecheck/tests/de-AI scan" 1
    ;;
  *)
    fail "review gate failed with exit $REVIEW_CODE" 2
    ;;
esac

printf '\n== Push and pull request ==\n'
git push -u origin "$BRANCH"

if [[ -z "$TITLE" ]]; then
  TITLE="$(git log -1 --pretty=%s)"
fi

gh label create auto-merge --color "0E8A16" --description "Enable quota-gated auto-merge after green checks" --force >/dev/null 2>&1 || true

PR_URL="$(gh pr list --head "$BRANCH" --state open --json url --jq '.[0].url' 2>/dev/null || true)"
if [[ -z "$PR_URL" || "$PR_URL" == "null" ]]; then
  PR_URL="$(gh pr create --base main --head "$BRANCH" --title "$TITLE" --body "Automated PR from scripts/auto-merge.sh.

- Zero-cost gate: typecheck, vitest, de-AI scan.
- Quota-aware review gate recorded in .orca/usage-log.jsonl.
- Squash merge only after required checks pass." --label auto-merge)"
fi
printf 'PR: %s\n' "$PR_URL"

if [[ "$MERGE_ALLOWED" -ne 1 ]]; then
  printf '\nauto-merge: PR opened; merge withheld until the reviewer returns PASS.\n'
  exit 4
fi

printf '\n== Squash merge ==\n'
if [[ "${NO_AUTO:-0}" != "1" ]]; then
  if gh pr merge "$PR_URL" --squash --auto --delete-branch; then
    printf 'auto-merge enabled (squash, delete branch). GitHub merges only after required checks pass.\n'
    exit 0
  fi
  printf 'Native auto-merge unavailable; waiting for checks instead.\n'
fi

gh pr checks "$PR_URL" --watch --fail-fast || fail "PR checks failed; not merging" 1
gh pr merge "$PR_URL" --squash --delete-branch
printf 'Merged: %s\n' "$PR_URL"
