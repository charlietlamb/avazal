#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
target="$root/.env.self-host"
if [ -e "$target" ] || [ -L "$target" ]; then
  printf '%s\n' 'Keeping the existing .env.self-host. Do not regenerate it for an existing deployment.'
  exit 0
fi

umask 077
database_password=$(openssl rand -hex 32)
auth_secret=$(openssl rand -hex 32)
cursor_key=$(openssl rand -hex 32)
(
  set -C
  {
    cat "$root/infra/self-host/example.env"
    printf '\nPOSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\nLEDGER_CURSOR_KEY=%s\n' \
      "$database_password" "$auth_secret" "$cursor_key"
  } > "$target"
)
printf '%s\n' 'Created .env.self-host. Set your public origins, sign-in provider and AWS resources before starting.'
