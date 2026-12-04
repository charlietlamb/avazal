#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=apps/desktop/scripts/local-install.sh
source "$(dirname "$0")/local-install.sh"
root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
checkout="${AVAZAL_BRANCH_DIR:-$branch_state/checkout}"
api_url="${AVAZAL_API_URL:-https://api.work.avazal.com}"
web_url="${AVAZAL_WEB_URL:-https://work.avazal.com}"
app="$applications/Avazal Dev.app"
mkdir -p "$branch_state"

branch="${1:-$(cat "$branch_state/branch" 2>/dev/null || true)}"
if [[ -z "$branch" ]]; then
  echo "Usage: bun desktop:branch <branch>, then bun desktop:branch to pull and rebuild it." >&2
  exit 1
fi
take_lock
started=$SECONDS

git -C "$root" fetch --quiet origin "+refs/heads/$branch:refs/remotes/origin/$branch"
git -C "$root" worktree prune
if [[ ! -e "$checkout/.git" ]]; then
  git -C "$root" worktree add --quiet --detach "$checkout" "origin/$branch"
fi
cd "$checkout"
git checkout --quiet --force --detach "origin/$branch"
git clean -fdq
echo "$branch" >"$branch_state/branch"
head=$(git rev-parse HEAD)
echo "Building $branch at $(git log -1 --format='%h %s')"
bun install --frozen-lockfile >/dev/null

read -r built built_api 2>/dev/null <"$branch_state/built" || true
renderer_only() {
  [[ -d "$app" && "${built_api:-}" == "$api_url" ]] &&
    git cat-file -e "${built:-none}^{commit}" 2>/dev/null &&
    ! git diff --name-only "$built" HEAD | grep -qvE '^(apps/web/|packages/ui/|docs/)'
}

restart() {
  pkill -TERM -f "^$app/Contents/MacOS/" || true
  while pgrep -qf "^$app/Contents/MacOS/"; do sleep 0.3; done
  "$@"
  open -g "$app"
}

cd apps/desktop
if renderer_only; then
  bun run build:renderer
  identity=$(codesign -dvv "$app" 2>&1 | sed -n 's/^Authority=//p' | head -1)
  swap() {
    rsync -a --delete --exclude 'dev/' --exclude '*.map' \
      ../web/.output-desktop/public/ "$app/Contents/Resources/renderer/"
    codesign --force --sign "$identity" \
      --preserve-metadata=entitlements,requirements,flags,runtime "$app"
    codesign --verify --deep --strict "$app"
  }
  restart swap
else
  select_identity
  AVAZAL_API_URL="$api_url" AVAZAL_WEB_URL="$web_url" bash scripts/package-local.sh dev
  restart bash scripts/install-app.sh "release/dev/mac-arm64/Avazal Dev.app" "$applications" "$backup"
fi
rm -f "$dev_installed"
echo "$head $api_url" >"$branch_state/built"
echo "Avazal Dev now runs $branch against $api_url ($((SECONDS - started))s)."
