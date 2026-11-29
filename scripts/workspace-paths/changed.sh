#!/usr/bin/env bash

WORKSPACE_PATHS_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

changed_paths() {
  local target="$1" from="$2" to="$3" runtime list spec
  local specs=()
  runtime="$(command -v node || command -v bun)" || return 1
  list="$("$runtime" "$WORKSPACE_PATHS_ROOT/scripts/workspace-paths/list.mjs" "$target" --git)" || return 1
  while IFS= read -r spec; do
    specs+=("$spec")
  done <<<"$list"
  git -C "$WORKSPACE_PATHS_ROOT" diff --name-only "$from" "$to" -- "${specs[@]}"
}
