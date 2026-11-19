#!/usr/bin/env bash
set -euo pipefail

root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
checkout="$HOME/Library/Caches/Avazal/ship/checkout"

git -C "$root" fetch -q origin main
if [[ "${1:-}" == --ci ]]; then
  gh workflow run desktop-release.yml --ref main ${2:+-f version="$2"}
  echo "Dispatched Desktop release for $(git -C "$root" rev-parse --short origin/main)."
  exit 0
fi

git -C "$root" worktree prune
if [[ ! -e "$checkout/.git" ]]; then
  git -C "$root" worktree add -q --detach "$checkout" origin/main
fi
git -C "$checkout" checkout -q --force --detach origin/main
cd "$checkout"
bun install --frozen-lockfile
bash apps/desktop/scripts/release.sh "$@"
