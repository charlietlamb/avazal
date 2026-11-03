#!/usr/bin/env bash

SERVICES_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVICES_DIR=""
SERVICES_PIDS=()
MOTO_VERSION="5.2.5"
WAITRESS_VERSION="3.0.2"

free_port() {
  bun "$SERVICES_ROOT/scripts/e2e/free-port.ts"
}

postgres_ready() {
  psql "$1" -qAtc "SELECT 1" >/dev/null 2>&1
}

aws_ready() {
  curl -sf -m 5 -o /dev/null "$1/moto-api/" 2>/dev/null \
    || curl -sf -m 5 -o /dev/null "$1/_localstack/health" 2>/dev/null
}

postgres_bin() {
  if command -v pg_ctl >/dev/null 2>&1; then
    dirname "$(command -v pg_ctl)"
    return
  fi
  find /usr/lib/postgresql /opt/homebrew/opt /usr/local/opt -maxdepth 3 -name pg_ctl -path '*bin*' 2>/dev/null \
    | sort -V | tail -1 | xargs -r dirname
}

as_postgres_user() {
  if [ "$(id -u)" = 0 ]; then
    runuser -u postgres -- "$@"
  else
    "$@"
  fi
}

start_private_postgres() {
  local bin port data
  bin="$(postgres_bin)"
  if [ -z "$bin" ]; then
    echo "no Postgres binaries found; run scripts/cloud/setup.sh" >&2
    return 1
  fi
  port="$(free_port)"
  data="$SERVICES_DIR/pgdata"
  mkdir -p "$data"
  if [ "$(id -u)" = 0 ]; then
    id postgres >/dev/null 2>&1 || useradd --system --no-create-home postgres
    chown -R postgres "$SERVICES_DIR"
  fi
  if ! as_postgres_user env LC_ALL=C "$bin/initdb" -D "$data" -U postgres --auth=trust -E UTF8 >"$SERVICES_DIR/initdb.log" 2>&1; then
    tail -20 "$SERVICES_DIR/initdb.log" >&2
    return 1
  fi
  if ! as_postgres_user env LC_ALL=C "$bin/pg_ctl" -D "$data" -l "$SERVICES_DIR/postgres.log" -w -t 60 \
    -o "-p $port -k $SERVICES_DIR -c listen_addresses=127.0.0.1 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=300" \
    start >/dev/null; then
    tail -20 "$SERVICES_DIR/postgres.log" >&2
    return 1
  fi
  SERVICES_PG_BIN="$bin"
  SERVICES_PG_DATA="$data"
  export E2E_ADMIN_URL="postgres://postgres:postgres@127.0.0.1:$port/postgres"
}

start_private_aws() {
  local port pid
  port="$(free_port)"
  if command -v uvx >/dev/null 2>&1; then
    uvx --quiet --from "moto[server]==$MOTO_VERSION" --with "waitress==$WAITRESS_VERSION" python -I "$SERVICES_ROOT/scripts/e2e/moto-server.py" "$port" >"$SERVICES_DIR/moto.log" 2>&1 &
  else
    python3 -I "$SERVICES_ROOT/scripts/e2e/moto-server.py" "$port" >"$SERVICES_DIR/moto.log" 2>&1 &
  fi
  pid=$!
  SERVICES_PIDS+=("$pid")
  export LOCALSTACK_URL="http://127.0.0.1:$port"
  for _ in $(seq 1 240); do
    if aws_ready "$LOCALSTACK_URL"; then return 0; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 0.25
  done
  echo "moto did not start" >&2
  tail -20 "$SERVICES_DIR/moto.log" >&2
  return 1
}

services_up() {
  local mode="${E2E_SERVICES:-auto}" shared_pg="postgres://postgres:postgres@127.0.0.1:5433/postgres" shared_aws="http://127.0.0.1:4566"
  SERVICES_DIR="$(mktemp -d /tmp/avazal-services.XXXXXX)"
  chmod 755 "$SERVICES_DIR"
  if [ -n "${E2E_ADMIN_URL:-}" ]; then
    postgres_ready "$E2E_ADMIN_URL" || { echo "E2E_ADMIN_URL is not reachable" >&2; return 1; }
  elif [ "$mode" != private ] && postgres_ready "$shared_pg"; then
    export E2E_ADMIN_URL="$shared_pg"
  else
    start_private_postgres || return 1
  fi
  if [ -n "${LOCALSTACK_URL:-}" ]; then
    aws_ready "$LOCALSTACK_URL" || { echo "LOCALSTACK_URL is not reachable" >&2; return 1; }
  elif [ "$mode" != private ] && aws_ready "$shared_aws"; then
    export LOCALSTACK_URL="$shared_aws"
  else
    start_private_aws || return 1
  fi
  export TEST_DATABASE_URL="$E2E_ADMIN_URL"
}

services_down() {
  for pid in ${SERVICES_PIDS[@]+"${SERVICES_PIDS[@]}"}; do
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill -TERM "$pid" 2>/dev/null || true
  done
  if [ -n "${SERVICES_PG_DATA:-}" ]; then
    as_postgres_user "$SERVICES_PG_BIN/pg_ctl" -D "$SERVICES_PG_DATA" -m immediate stop >/dev/null 2>&1 || true
  fi
  if [ -n "$SERVICES_DIR" ]; then
    rm -rf "$SERVICES_DIR"
  fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  trap services_down EXIT
  services_up
  echo "services ready postgres=$E2E_ADMIN_URL aws=$LOCALSTACK_URL" >&2
  "$@"
fi
