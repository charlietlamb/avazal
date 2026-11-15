#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/deploy-server.sh"

BACKUP_DIR="${BACKUP_DIR:-$HOME/Documents/avazal/local-backups}"

primary_key() {
  psql "$1" -XAtc "select string_agg(a.attname, ', ' order by array_position(i.indkey, a.attnum))
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = 'public.$2'::regclass and i.indisprimary"
}

export_rows() {
  local url="$1" query="$2" file="$3"
  psql "$url" -Xqc "\copy ($query) to '$file' csv header"
  log "backed up $(psql "$url" -XAtc "select count(*) from ($query) rows") rows to $file"
}

backup_tag() {
  local url="$1" tag="$2" dir item table column
  dir="$BACKUP_DIR/prod-$tag-$(date +%Y-%m-%d)"
  mkdir -p "$dir"
  while read -r item; do
    if [[ $item == *.* ]]; then
      table="${item%%.*}"
      column="${item#*.}"
      export_rows "$url" "select $(primary_key "$url" "$table"), $column from public.$table where $column is not null" "$dir/$item.csv"
    else
      export_rows "$url" "select * from public.$item" "$dir/$item.csv"
    fi
  done < <(jq -r --arg tag "$tag" '.[$tag] | keys[]' "$ROOT/packages/db/drizzle/data-loss.json")
}

backup_main() {
  local url tags tag
  tags="$(pending_data_loss)"
  if [ -z "$tags" ]; then
    log "no pending migrations drop data"
    return
  fi
  url="$(direct_database_url)"
  for tag in $tags; do
    backup_tag "$url" "$tag"
  done
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  backup_main
fi
