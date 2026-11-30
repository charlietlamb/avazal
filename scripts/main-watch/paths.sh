#!/usr/bin/env bash
# shellcheck disable=SC2034

cache="${AVAZAL_CACHE_DIR:-$HOME/Library/Caches/Avazal}"
state="$cache/main-watch"
checkout="$state/checkout"
tick_lock="$state/tick.lock"
web_deploy_hook="$state/vercel-deploy-hook"
log_file="$HOME/Library/Logs/Avazal/main-watch.log"
label=com.avazal.main-watch
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$state" "$(dirname "$log_file")"
