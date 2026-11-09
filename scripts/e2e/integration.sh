#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
QUARANTINE="$ROOT/scripts/e2e/quarantine.txt"
MODE="${E2E_QUARANTINE:-exclude}"
source "$ROOT/scripts/e2e/services.sh"
trap services_down EXIT
cd "$ROOT"
# AWS SDK clients use the default credential chain; moto accepts any keys.
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
services_up

selected() {
  local files
  files="$(git ls-files '*.integration.test.ts' | grep -E "^$1/")"
  if [ "$MODE" = only ]; then
    grep -Fxf "$QUARANTINE" <<<"$files" || true
  else
    grep -Fxvf "$QUARANTINE" <<<"$files" || true
  fi
}

failed=()
for group in $(git ls-files '*.integration.test.ts' | cut -d/ -f1-2 | sort -u); do
  if [ -n "${1:-}" ] && [ "$group" != "$1" ]; then continue; fi
  files="$(selected "$group")"
  if [ -z "$files" ]; then continue; fi
  echo "--- $group"
  if ! bun test --timeout 30000 $(sed 's|^|./|' <<<"$files"); then
    failed+=("$group")
  fi
done

bun --cwd packages/testing leaks || failed+=("leaks")
if [ "${#failed[@]}" -gt 0 ]; then
  echo "integration failures: ${failed[*]}" >&2
  [ "$MODE" = only ] || exit 1
fi
