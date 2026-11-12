# shellcheck shell=bash
# Content hash of the tracked and untracked files under the given repository paths, plus any lines on stdin.

inputs_key() (
  set -euo pipefail
  local files
  cd "$(git rev-parse --show-toplevel)"
  files=$(git ls-files -co --exclude-standard --deduplicate -- "$@" | while IFS= read -r file; do
    if [[ -f "$file" ]]; then printf '%s\n' "$file"; fi
  done)
  {
    cat
    printf '%s\n' "$files"
    git hash-object --stdin-paths <<<"$files"
  } | shasum -a 256 | cut -d ' ' -f1
)
