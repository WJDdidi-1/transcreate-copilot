#!/usr/bin/env bash
# Install the transcreate-social Agent Skill for Claude Code and OpenCode.
#
# The script is idempotent and uses symlinks, so edits in this repository are visible to every
# host immediately. If a real file or directory already exists at the destination, it is moved
# to a timestamped backup instead of being deleted.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$ROOT/packages/skill/transcreate-social"
NAME="transcreate-social"
DRY_RUN=0
HOME_DIR="${HOME:?HOME is not set}"

usage() {
  cat <<'USAGE'
Usage: scripts/install-skill.sh [--dry-run] [--help]

Installs packages/skill/transcreate-social as a symlink in:
  ~/.claude/skills/transcreate-social
  ~/.config/opencode/skills/transcreate-social

Existing real directories are moved to transcreate-social.backup.<timestamp>.
USAGE
}

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ ! -d "$SOURCE" ]]; then
  echo "Cannot find the skill at $SOURCE" >&2
  echo "Run this script from a checkout of the transcreate-copilot repository." >&2
  exit 1
fi

if [[ ! -f "$SOURCE/SKILL.md" ]]; then
  echo "Refusing to install: $SOURCE/SKILL.md is missing." >&2
  exit 1
fi

run() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    printf '  [dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

install_one() {
  local target_dir="$1"
  local dest="$target_dir/$NAME"

  echo "Installing into $target_dir"
  run mkdir -p "$target_dir"

  if [[ -L "$dest" ]]; then
    local current
    current="$(readlink "$dest")"
    if [[ "$current" == "$SOURCE" ]]; then
      echo "  already linked -> $SOURCE"
      return 0
    fi
    echo "  replacing stale symlink -> $current"
    run rm -f "$dest"
  elif [[ -e "$dest" ]]; then
    local backup="$dest.backup.$(date +%Y%m%d%H%M%S)"
    echo "  existing path found; moving it to $backup"
    run mv "$dest" "$backup"
  fi

  run ln -s "$SOURCE" "$dest"
  echo "  linked $dest -> $SOURCE"
}

install_one "$HOME_DIR/.claude/skills"
install_one "$HOME_DIR/.config/opencode/skills"

echo
echo "Skill installed. Restart Claude Code / OpenCode to pick it up."
echo "Next: build the MCP server with 'pnpm --filter @transcreate/mcp-server build'"
echo "and add it to your host. See packages/skill/README.md for config snippets."
