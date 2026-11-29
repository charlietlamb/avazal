#!/usr/bin/env bash
set -uo pipefail

cd "${1:-$(dirname "$0")/../..}"

used_mb() { free -m | awk '/^Mem:/ {print $3}'; }

measure() {
  local label=$1
  shift
  local idle peak start status
  idle=$(used_mb)
  peak=$idle
  start=$EPOCHREALTIME
  "$@" >/tmp/perf-typecheck.log 2>&1 &
  local pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    local now
    now=$(used_mb)
    ((now > peak)) && peak=$now
    sleep 0.25
  done
  wait "$pid"
  status=$?
  printf '%-34s exit %d  wall %6.1fs  peak +%d MB over %d MB idle\n' \
    "$label" "$status" "$(awk "BEGIN {print $EPOCHREALTIME - $start}")" $((peak - idle)) "$idle"
  grep -E "^ *(Tasks|Cached):" /tmp/perf-typecheck.log | sed 's/^ */    /'
}

project() {
  local dir=$1 status
  echo "== $dir ($(cd "$dir" && bun x tsc --version))"
  (cd "$dir" && /usr/bin/time -f "wall %es  max RSS %M KB" \
    bun run typecheck --extendedDiagnostics --incremental false) >/tmp/perf-typecheck.log 2>&1
  status=$?
  grep -E "^(Files|Types|Instantiations|Memory used|Check time|Total time):|^wall|heap out of memory" /tmp/perf-typecheck.log |
    sed 's/^/    /'
  echo "    exit $status"
}

rm -f apps/web/tsconfig.tsbuildinfo
measure "cold: bun run typecheck --force" bun run typecheck --force
measure "warm: bun run typecheck" bun run typecheck
edited=packages/config/src/config.ts
saved=$(mktemp)
cp "$edited" "$saved"
trap 'cp "$saved" "$edited"' EXIT
echo "// perf:typecheck $EPOCHREALTIME" >>"$edited"
measure "edit packages/config, rerun" bun run typecheck
cp "$saved" "$edited"
project apps/server
project apps/web
