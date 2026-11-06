#!/usr/bin/env bash
set -u

SKIP_BUILD=0
RUN_BUILD=1

NON_WEB_PATHS='^(docs/|apps/server/|apps/desktop/|apps/web/e2e/|apps/web/tests/|infra/|scripts/|\.claude/|\.agents/|packages/(slack-fake|gmail-fake|testing)/|packages/[^/]+/tests/)|\.md$|\.test\.tsx?$'

case "${VERCEL_GIT_COMMIT_REF:-}" in
  devin/* | charlie/*)
    if [ "${VERCEL_ENV:-}" != production ]; then
      echo "Skipping the preview for agent branch ${VERCEL_GIT_COMMIT_REF}"
      exit "$SKIP_BUILD"
    fi
    ;;
esac

previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$previous" ] || ! git cat-file -e "$previous^{commit}" 2>/dev/null; then
  echo "No previous commit to compare; building"
  exit "$RUN_BUILD"
fi

if ! changed="$(git diff --name-only "$previous" HEAD)"; then
  echo "Could not compare with $previous; building"
  exit "$RUN_BUILD"
fi

if [ -n "$changed" ] && ! echo "$changed" | grep -qvE "$NON_WEB_PATHS"; then
  echo "No web changes since $previous; skipping the build"
  exit "$SKIP_BUILD"
fi

echo "Web files changed; building"
exit "$RUN_BUILD"
