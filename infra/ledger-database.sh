#!/usr/bin/env bash
set -euo pipefail

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/deploy-server.sh"
source "$INFRA/server.sh"

SQL="$ROOT/apps/ledger-api/sql"

parameter_exists() {
  aws_ ssm get-parameter --name "$1" --query Parameter.Name --output text >/dev/null 2>&1
}

with_role() {
  local url="$1" role="$2" password="$3"
  echo "${url%%://*}://${role}:${password}@${url#*@}"
}

ensure_database_role() {
  local admin="$1" role="$2" name="$3" base="$4" password
  if parameter_exists "$name"; then
    note "database role $role ($name)"
    return
  fi
  password="$(openssl rand -hex 32 | tr -d '\n')"
  psql "$admin" -Xq -v role="$role" -v password="$password" <<<"alter role :\"role\" password :'password';"
  with_role "$base" "$role" "$password" >"$VALUES/$role"
  change ssm put-parameter --name "$name" --type SecureString --tier Standard --overwrite \
    --value "file://$VALUES/$role" >/dev/null
}

main() {
  local pooled admin
  [ "$DRY_RUN" != 1 ] || fail "ledger-database.sh changes role passwords and has no dry run"
  VALUES="$(mktemp -d)"
  trap 'rm -rf "$VALUES"' EXIT
  umask 077
  pooled="$(secret_value DATABASE_URL)"
  admin="${pooled/-pooler./.}"
  psql "$admin" -Xq -f "$SQL/roles.sql"
  ensure_database_role "$admin" ledger_migrator "$LEDGER_MIGRATOR_PARAMETER" "$admin"
  ensure_database_role "$admin" ledger_runtime "/${LEDGER_SECRETS_PREFIX}/DATABASE_URL" "$pooled"
  migrate_ledger
  psql "$admin" -Xq -f "$SQL/ledger-runtime.sql"
  if ! parameter_exists "/${LEDGER_SECRETS_PREFIX}/LEDGER_CURSOR_KEY"; then
    openssl rand -hex 32 | tr -d '\n' >"$VALUES/cursor"
    change ssm put-parameter --name "/${LEDGER_SECRETS_PREFIX}/LEDGER_CURSOR_KEY" --type SecureString \
      --tier Standard --value "file://$VALUES/cursor" >/dev/null
  fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
