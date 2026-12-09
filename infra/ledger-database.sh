#!/usr/bin/env bash
set -euo pipefail

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/deploy-server.sh"
source "$INFRA/server.sh"

SQL="$ROOT/apps/ledger-api/sql"

secret_exists() {
  infisical_secret "$1" "$2" >/dev/null 2>&1
}

store_secret() {
  infisical_cli secrets set "$1=@$VALUES/$1" --path "$2" >/dev/null
  note "stored $1 in Infisical $INFISICAL_ENV $2"
}

with_role() {
  local url="$1" role="$2" password="$3"
  echo "${url%%://*}://${role}:${password}@${url#*@}"
}

ensure_database_role() {
  local admin="$1" role="$2" name="$3" path="$4" base="$5" password
  if secret_exists "$name" "$path"; then
    note "database role $role ($name)"
    return
  fi
  password="$(openssl rand -hex 32 | tr -d '\n')"
  psql "$admin" -Xq -v role="$role" -v password="$password" <<<"alter role :\"role\" password :'password';"
  with_role "$base" "$role" "$password" | tr -d '\n' >"$VALUES/$name"
  store_secret "$name" "$path"
}

main() {
  local pooled admin
  [ "$DRY_RUN" != 1 ] || fail "ledger-database.sh changes role passwords and has no dry run"
  VALUES="$(mktemp -d)"
  trap 'rm -rf "$VALUES"' EXIT
  umask 077
  pooled="$(infisical_secret DATABASE_URL /app)"
  admin="${pooled/-pooler./.}"
  psql "$admin" -Xq -f "$SQL/roles.sql"
  ensure_database_role "$admin" ledger_migrator LEDGER_MIGRATOR_DATABASE_URL /deploy "$admin"
  ensure_database_role "$admin" ledger_runtime LEDGER_DATABASE_URL /ledger "$pooled"
  ensure_database_role "$admin" ledger_agent LEDGER_AGENT_DATABASE_URL /ledger "$admin"
  migrate_ledger "$(ledger_database_url)"
  bootstrap_agent
  psql "$admin" -Xq -f "$SQL/ledger-runtime.sql"
  if ! secret_exists LEDGER_CURSOR_KEY /ledger; then
    openssl rand -hex 32 | tr -d '\n' >"$VALUES/LEDGER_CURSOR_KEY"
    store_secret LEDGER_CURSOR_KEY /ledger
  fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
