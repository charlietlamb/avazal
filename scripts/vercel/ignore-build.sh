#!/usr/bin/env bash
set -u

SKIP_BUILD=0
RUN_BUILD=1

version_at() {
  git show "$1:apps/web/package.json" 2>/dev/null |
    node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0, "utf8")).version ?? "")' 2>/dev/null
}

previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -n "$previous" ] && ! git cat-file -e "$previous^{commit}" 2>/dev/null &&
  ! git fetch --quiet --depth=1 origin "$previous" 2>/dev/null; then
  previous=""
fi
base="${previous:-HEAD^}"

current="$(version_at HEAD)"
if ! before="$(version_at "$base")" || [ -z "$before" ]; then
  echo "Could not read the web version at $base; building"
  exit "$RUN_BUILD"
fi

if [ "$current" = "$before" ]; then
  echo "Web version is still $current; skipping the build (bump apps/web/package.json to deploy)"
  exit "$SKIP_BUILD"
fi

echo "Web version $before -> $current; building"
exit "$RUN_BUILD"
