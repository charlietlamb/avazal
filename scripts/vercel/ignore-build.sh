#!/usr/bin/env bash
set -u

SKIP_BUILD=0
RUN_BUILD=1

source "$(dirname "${BASH_SOURCE[0]}")/../workspace-paths/changed.sh"

previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$previous" ] || ! git cat-file -e "$previous^{commit}" 2>/dev/null; then
  echo "No previous commit to compare; building"
  exit "$RUN_BUILD"
fi

if ! changed="$(changed_paths web "$previous" HEAD)"; then
  echo "Could not compare with $previous; building"
  exit "$RUN_BUILD"
fi

if [ -z "$changed" ]; then
  echo "No web changes since $previous; skipping the build"
  exit "$SKIP_BUILD"
fi

echo "Web files changed; building"
exit "$RUN_BUILD"
