#!/usr/bin/env bash
set -euo pipefail

MIGRATIONS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../packages/db/drizzle" && pwd)"
JOURNAL="$MIGRATIONS_DIR/meta/_journal.json"
BREAKING_ACCEPTED="$MIGRATIONS_DIR/breaking.json"

migration_count() {
  jq '.entries | length' "$JOURNAL"
}

classify_migration() {
  local tag="$1" previous
  previous="$MIGRATIONS_DIR/meta/$(printf '%04d' $((10#${tag%%_*} - 1)))_snapshot.json"
  [ -f "$previous" ] || previous=/dev/null
  jq -Rrs --arg tag "$tag" --slurpfile before "$previous" '
    def dropped_required($schema; $table; $column):
      ($before[0].tables["\($schema // "public").\($table)"].columns[$column] // {}) as $c
      | ($c.notNull // false) and ($c | has("default") | not) and ($c.generated == null);
    def kind:
      ascii_upcase as $s
      | if $s | test("\\bRENAME\\b|\\bSET DATA TYPE\\b|ALTER COLUMN \\S+ TYPE\\b|\\bSET NOT NULL\\b|\\bDROP DEFAULT\\b")
        then "breaking"
        elif ($s | test("\\bADD COLUMN\\b")) and ($s | test("\\bNOT NULL\\b"))
          and ($s | test("\\bDEFAULT\\b|\\bGENERATED\\b") | not)
        then "breaking"
        elif $s | test("\\bDROP COLUMN\\b") then
          (capture("(?i)ALTER TABLE (\"(?<schema>[^\"]+)\"\\.)?\"(?<table>[^\"]+)\" DROP COLUMN (IF EXISTS )?\"(?<column>[^\"]+)\"")
            // {table: "", column: ""}) as $d
          | if dropped_required($d.schema; $d.table; $d.column) then "breaking" else "contract" end
        elif $s | test("\\bDROP (TABLE|TYPE|VIEW|MATERIALIZED VIEW|FUNCTION|SEQUENCE|SCHEMA)\\b") then "contract"
        elif $s | test("^(ALTER TABLE \\S+ )?DROP (CONSTRAINT|INDEX)\\b|\\bDROP NOT NULL\\b|ADD CONSTRAINT \\S+ CHECK\\b|\\b(DIS|EN)ABLE ROW LEVEL SECURITY\\b|^(UPDATE|DELETE|INSERT|TRUNCATE)\\b")
        then "relax"
        else "expand" end;
    [split("--> statement-breakpoint")[]
      | gsub("--[^\n]*"; "") | gsub("\\s+"; " ") | ltrimstr(" ") | rtrimstr(" ")
      | select(length > 0) | {sql: ., kind: kind}] as $statements
    | ($statements | map(.kind) | unique) as $kinds
    | (if $kinds | index("breaking") then "breaking"
       elif ($kinds | index("contract")) and ($kinds | index("expand")) then "mixed"
       elif $kinds | index("contract") then "contract"
       else "expand" end) as $class
    | [$tag, $class,
        (if $class == "breaking" then $statements | map(select(.kind == "breaking"))[0].sql[:140]
         elif $class == "mixed" then "adds and drops in one file"
         else "" end)]
    | @tsv' "$MIGRATIONS_DIR/$tag.sql"
}

plan_migrations() {
  local applied="$1"
  jq -r '.entries[].tag' "$JOURNAL" | tail -n +"$((applied + 1))" | while read -r tag; do
    classify_migration "$tag" || exit 1
  done | jq -Rrs --argjson applied "$applied" --slurpfile accepted "$BREAKING_ACCEPTED" '
    [split("\n")[] | select(length > 0) | split("\t") | {tag: .[0], class: .[1], reason: .[2]}] as $pending
    | ([$pending | to_entries[] | select(.value.class == "expand") | .key] | max // -1) as $last_expand
    | ([$pending | to_entries[] | select(.value.class == "contract") | .key] | min // ($pending | length)) as $first_contract
    | [$pending | to_entries[]
        | select((.value.class | IN("breaking", "mixed")) or (.value.class == "contract" and .key < $last_expand))
        | .value + {reason: (if .value.class == "contract" then "later migrations in this deploy add schema" else .value.reason end)}
      ] as $blocked
    | ($blocked | map(select($accepted[0][.tag] == null))) as $unaccepted
    | ($pending | map("migration \(.tag): \(.class)\(if .reason != "" then " (\(.reason))" else "" end)")[]),
      (if ($blocked | length) == 0 then
         "plan: \($first_contract) before the update, \(($pending | length) - $first_contract) after the new revision is healthy",
         "before=\($applied + $first_contract)"
       elif ($unaccepted | length) == 0 then
         "plan: all \($pending | length) before the update; breaking.json accepts errors from the old revision until the new one serves",
         "before=\($applied + ($pending | length))"
       else
         ($unaccepted[] | "blocked: \(.tag) is \(.class): \(.reason)"),
         "blocked=\($unaccepted | map(.tag) | join(" "))"
       end)'
}

before_update_count() {
  local plan before
  plan="$(plan_migrations "$1")" || return 1
  grep -v '^before=\|^blocked=' <<<"$plan" | sed 's/^/migrations: /' >&2
  if grep -q '^blocked=' <<<"$plan"; then
    echo "migrations: the running revision cannot serve the schema these produce. Split them into an expand migration before the update and a contract migration after the new revision is healthy, or list each tag in packages/db/drizzle/breaking.json with the reason a short error window is acceptable." >&2
    return 1
  fi
  before="$(sed -n 's/^before=//p' <<<"$plan")"
  [[ "$before" =~ ^[0-9]+$ ]] || { echo "migrations: could not plan from $1 applied" >&2; return 1; }
  echo "$before"
}

first_non_additive() {
  jq -Rrs --arg tag "$1" '
    def unparenthesised: if test("\\([^()]*\\)") then gsub("\\([^()]*\\)"; "") | unparenthesised else . end;
    def additive_action:
      test("^ADD CONSTRAINT\\b")
      or (test("^ADD\\b") and (test("\\bNOT NULL\\b") and (test("\\bDEFAULT\\b|\\bGENERATED\\b") | not) | not));
    def additive:
      ascii_upcase as $s
      | if $s | test("^CREATE (UNIQUE )?INDEX\\b|^CREATE (TABLE|TYPE|SCHEMA|SEQUENCE|EXTENSION|FUNCTION)\\b|^CREATE (CONSTRAINT )?TRIGGER\\b|^ALTER TYPE \\S+ ADD VALUE\\b")
        then true
        elif $s | test("^ALTER TABLE (IF EXISTS )?(ONLY )?\\S+ ADD\\b") then
          $s | unparenthesised | sub("^ALTER TABLE (IF EXISTS )?(ONLY )?\\S+ "; "") | split(",")
          | map(ltrimstr(" ") | additive_action) | all
        else false end;
    [split("--> statement-breakpoint")[]
      | gsub("(?s)/\\*.*?\\*/"; "") | gsub("--[^\n]*"; "")
      | gsub("(?s)(?<q>\\$[A-Za-z_0-9]*\\$).*?\\k<q>"; "$$")
      | split(";")[]
      | gsub("\\s+"; " ") | ltrimstr(" ") | rtrimstr(" ")
      | select(length > 0 and (additive | not))][0] // empty
    | [$tag, .[:140]] | @tsv' "$MIGRATIONS_DIR/$1.sql"
}

non_additive_migrations() {
  jq -r '.entries[].tag' "$JOURNAL" | tail -n +"$(($1 + 1))" | while read -r tag; do
    jq -e --arg tag "$tag" 'has($tag)' "$BREAKING_ACCEPTED" >/dev/null || first_non_additive "$tag" || exit 1
  done
}

check_migrations() {
  local unaccepted
  unaccepted="$(jq -r '.entries[].tag' "$JOURNAL" | while read -r tag; do classify_migration "$tag" || exit 1; done \
    | jq -Rr --slurpfile accepted "$BREAKING_ACCEPTED" 'split("\t") | select(.[1] | IN("breaking", "mixed"))
      | select($accepted[0][.[0]] == null) | "\(.[0]) is \(.[1]): \(.[2])"')"
  if [ -n "$unaccepted" ]; then
    echo "$unaccepted" >&2
    echo "The running revision cannot serve the schema these produce. Split them into an expand migration before the update and a contract migration after the new revision is healthy, or list each tag in packages/db/drizzle/breaking.json with the reason a short error window is acceptable." >&2
    return 1
  fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  case "${1:-check}" in
    check) check_migrations ;;
    plan) before_update_count "${2:?usage: bash infra/migrations.sh plan <applied count>}" ;;
    *) echo "usage: bash infra/migrations.sh [check|plan <applied count>]" >&2; exit 1 ;;
  esac
fi
