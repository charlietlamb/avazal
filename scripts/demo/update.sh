#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BUNDLE_ID=com.avazal.desktop.demo
NAME="Avazal Demo"

skip() {
  echo "$NAME not updated: $*"
  exit 0
}

demo_in_front() {
  [ "$(uname -s)" = Darwin ] &&
    lsappinfo info -only bundleid "$(lsappinfo front)" 2>/dev/null | grep "\"$BUNDLE_ID\"" >/dev/null
}

app_running() {
  pgrep -qf "$NAME.app/Contents/MacOS/$NAME "
}

stack_running() {
  bash "$ROOT/scripts/demo/demo.sh" status 2>/dev/null | grep '^  server  running' >/dev/null
}

edits_upstream_touches() {
  comm -12 \
    <(git diff --name-only HEAD | sort) \
    <(git diff --name-only HEAD origin/main | sort)
}

cd "$ROOT"
branch="$(git branch --show-current)"
[ "$branch" = main ] || skip "the checkout is on $branch, not main"
demo_in_front && skip "it is the app in front; run again when you're not presenting"

git fetch -q origin main
before="$(git rev-parse --short HEAD)"
if ! git merge-base --is-ancestor HEAD origin/main; then
  skip "local main has commits that aren't on origin/main"
fi
clashes="$(edits_upstream_touches)"
[ -z "$clashes" ] || skip "uncommitted edits overlap new commits on main: $(echo "$clashes" | tr '\n' ' ')"
git merge -q --ff-only --autostash origin/main
after="$(git rev-parse --short HEAD)"

was_app=0 was_stack=0
app_running && was_app=1
stack_running && was_stack=1

bun install --frozen-lockfile >/dev/null
bash "$ROOT/scripts/demo/install.sh" >/dev/null

if [ "$was_stack" = 1 ]; then
  bash "$ROOT/scripts/demo/demo.sh" down >/dev/null
  bash "$ROOT/scripts/demo/demo.sh" up >/dev/null
fi
if [ "$was_app" = 1 ]; then
  open -g -b "$BUNDLE_ID"
fi

pulled="$([ "$before" = "$after" ] && echo "already on $after" || echo "pulled $before..$after")"
restarted="$([ "$was_app" = 1 ] && echo "restarted in the background" || echo "not running, opens on the new build next time")"
stack="$([ "$was_stack" = 1 ] && echo "; demo stack restarted on the new code (browsers are signed out)" || echo "")"
echo "$NAME updated: $pulled; $restarted$stack"
