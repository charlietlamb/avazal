# shellcheck shell=bash
# Loads the Developer ID certificate and notarization key into a private folder and gives them only to the command run through with_apple_signing.
# electron-builder lists the certificate's keychain while it runs, so the local-update lock keeps desktop:update from picking that identity up.

apple_dir=$(mktemp -d)
chmod 700 "$apple_dir"
apple_lock="${AVAZAL_CACHE_DIR:-$HOME/Library/Caches/Avazal}/local-update.lock"
apple_locked=0
apple_keychains=()

release_apple_signing() {
  rm -rf "$apple_dir"
  if [[ ${#apple_keychains[@]} -gt 0 ]]; then
    security list-keychains -d user -s "${apple_keychains[@]}"
  fi
  if [[ $apple_locked == 1 ]]; then
    rmdir "$apple_lock" 2>/dev/null || true
  fi
}
trap release_apple_signing EXIT

apple_secret() {
  local value="${!1:-}"
  if [[ -z "$value" ]]; then
    value=$(infisical secrets get "$1" --profile="${AVAZAL_INFISICAL_PROFILE:-avazal}" --env=prod --path=/desktop --plain --silent 2>/dev/null) || true
  fi
  if [[ -z "$value" ]]; then
    echo "Missing $1. Run infisical login --profile=avazal, or set it in the environment." >&2
    return 1
  fi
  printf %s "$value"
}

load_apple_signing() {
  local umask_before
  umask_before=$(umask)
  umask 077
  apple_p12_password=$(apple_secret APPLE_DEVELOPER_ID_P12_PASSWORD) || return 1
  apple_key_id=$(apple_secret APPLE_API_KEY_ID) || return 1
  apple_issuer=$(apple_secret APPLE_API_ISSUER) || return 1
  apple_secret APPLE_DEVELOPER_ID_P12 | base64 --decode >"$apple_dir/identity.p12" || return 1
  apple_secret APPLE_API_KEY_P8 | base64 --decode >"$apple_dir/AuthKey.p8" || return 1
  unset APPLE_DEVELOPER_ID_P12 APPLE_DEVELOPER_ID_P12_PASSWORD APPLE_API_KEY_P8 APPLE_API_KEY_ID APPLE_API_ISSUER
  umask "$umask_before"
}

with_apple_signing() {
  mkdir -p "$(dirname "$apple_lock")"
  until mkdir "$apple_lock" 2>/dev/null; do
    sleep 5
  done
  apple_locked=1
  while IFS= read -r keychain; do
    apple_keychains+=("$keychain")
  done < <(security list-keychains -d user | sed 's/^ *"//; s/"$//')
  CSC_LINK="$apple_dir/identity.p12" CSC_KEY_PASSWORD="$apple_p12_password" \
    APPLE_API_KEY="$apple_dir/AuthKey.p8" APPLE_API_KEY_ID="$apple_key_id" APPLE_API_ISSUER="$apple_issuer" \
    "$@"
}
