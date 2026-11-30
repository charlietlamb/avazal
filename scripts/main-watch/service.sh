#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/paths.sh"

root=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
service="gui/$(id -u)/$label"
interval="${MAIN_WATCH_INTERVAL:-300}"

ensure_checkout() {
  git -C "$root" fetch --quiet origin main
  git -C "$root" worktree prune
  if [[ ! -e "$checkout/.git" ]]; then
    git -C "$root" worktree add --quiet --detach "$checkout" origin/main
  fi
  if [[ ! -f "$checkout/scripts/main-watch/tick.sh" ]]; then
    git -C "$checkout" checkout --quiet --force --detach origin/main
  fi
}

install() {
  ensure_checkout
  mkdir -p "$(dirname "$plist")"
  python3 - "$plist" "$label" "$checkout" "$log_file" "$interval" "$PATH" <<'PY'
import plistlib, sys, os
path, label, checkout, log, interval, env_path = sys.argv[1:]
with open(path, 'wb') as f:
    plistlib.dump(dict(Label=label, ProgramArguments=['/bin/bash', checkout + '/scripts/main-watch/tick.sh'],
        WorkingDirectory=checkout, RunAtLoad=True, StartInterval=int(interval), ProcessType='Background',
        StandardOutPath=log, StandardErrorPath=log,
        EnvironmentVariables={'PATH': env_path, 'HOME': os.environ['HOME']}), f)
PY
  launchctl bootout "$service" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$plist"
  echo "Watching origin/main every ${interval}s. Logs: $log_file"
}

uninstall() {
  launchctl bootout "$service" 2>/dev/null || true
  rm -f "$plist"
  echo "Stopped watching main. The checkout at $checkout is kept."
}

status() {
  local loaded=no production
  launchctl print "$service" >/dev/null 2>&1 && loaded=yes
  production=$(curl -fsS --max-time 15 https://api.avazal.com/healthz/deep | jq -r .revision 2>/dev/null || echo unreachable)
  git -C "$root" fetch --quiet origin main
  echo "watching:        $loaded"
  echo "origin/main:     $(git -C "$root" log -1 --format='%h %s' origin/main)"
  echo "Avazal built:    $(cut -c1-9 "$state/built" 2>/dev/null || echo none)"
  echo "production:      ${production:0:9}"
  [[ -f "$state/restart" ]] && echo "restart pending: Avazal was in front"
  [[ -f "$state/failed-build" ]] && echo "build failed at: $(cut -c1-9 "$state/failed-build")"
  [[ -f "$state/failed-deploy" ]] && echo "deploy failed at: $(cut -c1-9 "$state/failed-deploy")"
  [[ -s $web_deploy_hook ]] && echo "web deployed:    $(cut -c1-9 "$state/web-deployed" 2>/dev/null || echo none)"
  [[ -f "$state/failed-web" ]] && echo "web failed at:   $(cut -c1-9 "$state/failed-web")"
  [[ -f "$state/deploy-note" ]] && echo "deploy:          $(cat "$state/deploy-note")"
  [[ -d "$tick_lock" ]] && echo "running now:     pid $(cat "$tick_lock/pid" 2>/dev/null)"
  echo "--- last log lines"
  tail -n 8 "$log_file" 2>/dev/null || true
}

run() {
  ensure_checkout
  bash "$checkout/scripts/main-watch/tick.sh" 2>&1 | tee -a "$log_file"
}

retry() {
  rm -f "$state/failed-build" "$state/failed-deploy" "$state/failed-web"
  run
}

deploy() {
  rm -f "$state/failed-deploy" "$state/failed-web"
  MAIN_WATCH_FORCE=1 run
}

case "${1:-status}" in
  install) install ;;
  uninstall) uninstall ;;
  status) status ;;
  run) run ;;
  retry) retry ;;
  deploy) deploy ;;
  logs) tail -n "${2:-60}" "$log_file" ;;
  *)
    echo "Usage: bun main:watch [install|uninstall|status|run|retry|deploy|logs]" >&2
    exit 1
    ;;
esac
