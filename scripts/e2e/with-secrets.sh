#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
while [ "$#" -gt 0 ] && [ "$1" != -- ]; do
  file="$ROOT/.e2e/$1.env"
  if [ ! -f "$file" ]; then
    echo "missing $file; run scripts/cloud/session.sh with the Infisical e2e identity" >&2
    exit 1
  fi
  set -a
  source "$file"
  set +a
  shift
done
shift
exec "$@"
