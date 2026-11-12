#!/usr/bin/env bash
# shellcheck disable=SC2034

applications="${AVAZAL_APPLICATIONS_DIR:-/Applications}"
cache="${AVAZAL_CACHE_DIR:-$HOME/Library/Caches/Avazal}"
backup="$cache/local-update-backup"
branch_state="$cache/branch-app"
dev_installed="$cache/build/dev/installed.key"

select_identity() {
  if [[ -z "${CSC_NAME:-}" ]]; then
    local identities
    identities=$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application:.*\)".*/\1/p')
    if [[ -n "$identities" && "$identities" != *$'\n'* ]]; then
      export CSC_NAME="$identities"
    else
      export CSC_NAME="Avazal Local Development"
    fi
  fi
  if [[ "$CSC_NAME" == "Avazal Local Development" ]]; then
    echo "Self-signed build: session data is kept out of the macOS Keychain so updates don't ask for approval. Use CSC_NAME with an Apple-issued identity to keep it in the Keychain." >&2
  fi
  if ! security find-identity -v -p codesigning | grep -Fq "\"$CSC_NAME\""; then
    echo "Run bash apps/desktop/scripts/setup-local-signing.sh once from the repository root." >&2
    exit 1
  fi
}

take_lock() {
  lock="$cache/local-update.lock"
  mkdir -p "$cache"
  if ! mkdir "$lock" 2>/dev/null; then
    echo "Another local update is running. If it was interrupted, remove $lock." >&2
    exit 1
  fi
  trap 'rmdir "$lock"' EXIT
}
