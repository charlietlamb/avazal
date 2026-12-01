#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BUN_VERSION="$(sed -n 's/.*"packageManager": "bun@\([^"]*\)".*/\1/p' "$ROOT/package.json")"
NODE_VERSION="22.21.1"
WEB_ONLY=false
if [ "${1:-}" = --web ]; then WEB_ONLY=true; fi
source "$ROOT/scripts/e2e/services.sh"
cd "$ROOT"

sudo_run() {
  if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi
}

if [ "$(uname -s)" = Linux ] && command -v apt-get >/dev/null 2>&1; then
  missing=()
  if [ "$WEB_ONLY" = false ]; then
    command -v xvfb-run >/dev/null 2>&1 || missing+=(xvfb xauth)
  fi
  command -v psql >/dev/null 2>&1 || missing+=(postgresql-client)
  ls /usr/lib/postgresql/*/bin/pg_ctl >/dev/null 2>&1 || missing+=(postgresql postgresql-contrib)
  command -v curl >/dev/null 2>&1 || missing+=(curl)
  command -v unzip >/dev/null 2>&1 || missing+=(unzip)
  command -v git >/dev/null 2>&1 || missing+=(git)
  if [ "$WEB_ONLY" = false ]; then
    ldconfig -p | grep -q libgtk-3.so.0 || missing+=(libgtk-3-0t64 libnss3 libxss1 libasound2t64 libgbm1 libxtst6 libsecret-1-0 dbus-x11 ffmpeg)
  fi
  if [ "${#missing[@]}" -gt 0 ]; then
    sudo_run apt-get update -qq
    DEBIAN_FRONTEND=noninteractive sudo_run apt-get install -y -qq "${missing[@]}" >/dev/null
  fi
  for service in postgresql; do
    sudo_run systemctl disable --now "$service" >/dev/null 2>&1 || true
  done
fi

if ! command -v bun >/dev/null 2>&1 || [ "$(bun --version)" != "$BUN_VERSION" ]; then
  curl -fsSL https://bun.sh/install | bash -s "bun-v$BUN_VERSION" >/dev/null
  export PATH="$HOME/.bun/bin:$PATH"
fi

if ! command -v uvx >/dev/null 2>&1; then
  curl -LsSf https://astral.sh/uv/install.sh | sh >/dev/null
  export PATH="$HOME/.local/bin:$PATH"
fi

node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$node_major" -lt 20 ]; then
  arch="$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')"
  os="$(uname -s | tr '[:upper:]' '[:lower:]')"
  mkdir -p "$HOME/.local/node" "$HOME/.local/bin"
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-$os-$arch.tar.gz" \
    | tar -xz -C "$HOME/.local/node" --strip-components 1
  ln -sf "$HOME/.local/node/bin/node" "$HOME/.local/bin/node"
  ln -sf "$HOME/.local/node/bin/npm" "$HOME/.local/bin/npm"
  ln -sf "$HOME/.local/node/bin/npx" "$HOME/.local/bin/npx"
  export PATH="$HOME/.local/bin:$PATH"
fi

if [ "$WEB_ONLY" = false ] && ! command -v nsc >/dev/null 2>&1; then
  curl -fsSL https://get.namespace.so/cloud/install.sh | NS_INSTALL_DIR="$HOME/.local/bin" sh >/dev/null
fi

pg_major() {
  "$1" --version 2>/dev/null | grep -oE '[0-9]+' | head -1
}

if [ "$(uname -s)" = Darwin ] && ! ls /opt/homebrew/opt/postgresql@1[5-9]/bin/pg_ctl >/dev/null 2>&1; then
  current_pg="$(command -v pg_ctl || true)"
  if [ -z "$current_pg" ] || [ "$(pg_major "$current_pg")" -lt 15 ]; then
    HOMEBREW_NO_AUTO_UPDATE=1 brew install -q postgresql@17 >/dev/null
  fi
fi

bun install --frozen-lockfile
uvx --quiet --from "moto[server]==$MOTO_VERSION" --with "waitress==$WAITRESS_VERSION" python -c "import moto, waitress"

if [ "$(uname -s)" = Linux ] && [ "$WEB_ONLY" = false ]; then
  (cd apps/web && bunx playwright install --with-deps chromium >/dev/null)
else
  (cd apps/web && bunx playwright install chromium >/dev/null)
fi

echo "cloud setup complete: bun $(bun --version), $(uvx --version 2>/dev/null | head -1)"
