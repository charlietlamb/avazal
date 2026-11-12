#!/usr/bin/env bash
# shellcheck disable=SC2034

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

backup="$HOME/Library/Caches/Avazal/local-update-backup"
branch_state="$HOME/Library/Caches/Avazal/branch-app"

take_lock() {
  lock="$HOME/Library/Caches/Avazal/local-update.lock"
  mkdir -p "$(dirname "$lock")"
  if ! mkdir "$lock" 2>/dev/null; then
    echo "Another local update is running. If it was interrupted, remove $lock." >&2
    exit 1
  fi
  trap 'rmdir "$lock"' EXIT
}

install_app() {
  local source="$1" name stage
  name=$(basename "$source")
  codesign --verify --deep --strict "$source"
  mkdir -p "$backup"
  stage=$(mktemp -d /Applications/.avazal-update.XXXXXX)
  ditto "$source" "$stage/$name"
  codesign --verify --deep --strict "$stage/$name"
  if [[ -d "/Applications/$name" ]]; then
    rm -rf "${backup:?}/$name"
    mv "/Applications/$name" "$backup/$name"
  fi
  if ! mv "$stage/$name" "/Applications/$name"; then
    mv "$backup/$name" "/Applications/$name"
    exit 1
  fi
  rmdir "$stage"
}
