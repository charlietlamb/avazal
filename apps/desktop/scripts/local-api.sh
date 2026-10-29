#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../../.."
env_dir="${AVAZAL_LOCAL_ENV_DIR:-$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")}"
cache="$HOME/Library/Caches/Avazal/local-api"
label=com.avazal.local-api
service="gui/$(id -u)/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$cache" "$(dirname "$plist")"
chmod 700 "$cache"
lock="$cache/install.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "Another local API update is running." >&2
  exit 1
fi
trap 'rmdir "$lock"' EXIT
mkdir -p "$cache/env"
for name in .infisical.yaml .infisical.json .env .env.local; do
  if [[ -f "$env_dir/$name" ]]; then
    install -m 600 "$env_dir/$name" "$cache/env/$name"
  fi
done
env_dir="$cache/env"
bun_bin=$(command -v bun)
infisical_bin=$(command -v infisical)
"$bun_bin" build apps/server/src/server.ts --target=bun --outdir="$cache/build" > "$cache/build.log" 2>&1
hash=$(shasum -a 256 "$cache/build/server.js" | cut -d ' ' -f1)
bundle="$cache/$hash.js"
cp "$cache/build/server.js" "$bundle"
if [[ -f "$cache/current" && "$(cat "$cache/current")" == "$hash" ]] && curl -fsS --max-time 2 http://127.0.0.1:3008/v1/health >/dev/null; then
  echo "Local API is already current and healthy."
  exit 0
fi
if lsof -tiTCP:3009 -sTCP:LISTEN >/dev/null; then
  echo "Port 3009 is in use; cannot validate the local API." >&2
  exit 1
fi
run=(env -u INFISICAL_TOKEN -u INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN "$infisical_bin" run --profile="${AVAZAL_INFISICAL_PROFILE:-avazal}" --env=dev --recursive --silent -- env HOST=127.0.0.1 WORKER_ENABLED=false SLACK_SOCKET_MODE=false)
cd "$env_dir"
"${run[@]}" PORT=3009 "$bun_bin" --env-file="$env_dir/.env" --env-file="$env_dir/.env.local" "$bundle" > "$cache/preflight.log" 2>&1 &
probe=$!
cleanup() {
  pkill -TERM -P "$probe" 2>/dev/null || true
  kill "$probe" 2>/dev/null || true
}
trap 'cleanup; rmdir "$lock"' EXIT
healthy=false
for ((i=0; i<30; i++)); do
  if curl -fsS --max-time 1 http://127.0.0.1:3009/v1/health >/dev/null 2>&1; then healthy=true; break; fi
  sleep 1
done
if [[ "$healthy" != true ]]; then
  echo "Local API validation failed. Existing service unchanged. See $cache/preflight.log" >&2
  exit 1
fi
cleanup
trap 'rmdir "$lock"' EXIT
python3 - "$plist" "$label" "$env_dir" "$cache" "${run[@]}" PORT=3008 "$bun_bin" --env-file="$env_dir/.env" --env-file="$env_dir/.env.local" "$bundle" <<'PY'
import plistlib, sys
path, label, cwd, cache, *args = sys.argv[1:]
with open(path, 'wb') as f:
    plistlib.dump(dict(Label=label, ProgramArguments=['/usr/bin/env', *args[1:]], WorkingDirectory=cwd,
        RunAtLoad=True, KeepAlive=True, ThrottleInterval=30,
        StandardOutPath=cache+'/server.log', StandardErrorPath=cache+'/server.log',
        EnvironmentVariables={'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin'}), f)
PY
launchctl bootout "$service" 2>/dev/null || true
for ((i=0; i<10; i++)); do
  if launchctl bootstrap "gui/$(id -u)" "$plist" 2>/dev/null; then break; fi
  sleep 1
done
for ((i=0; i<30; i++)); do
  if curl -fsS --max-time 1 http://127.0.0.1:3008/v1/health >/dev/null 2>&1; then
    printf '%s' "$hash" > "$cache/current"
    echo "Stable local API ready at http://127.0.0.1:3008; logs: $cache/server.log"
    exit 0
  fi
  sleep 1
done
echo "Local API did not become healthy. See $cache/server.log" >&2
exit 1
