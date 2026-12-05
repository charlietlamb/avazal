#!/usr/bin/env bash
set -euo pipefail

script="$(dirname "${BASH_SOURCE[0]}")/deploy.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
REAL_GIT="$(command -v git)"
export PATH="$tmp:$PATH" AWS_REGION=us-east-2 STATE="$tmp/service.json" ORIGINAL="$tmp/original.json" BUN_CALLS="$tmp/bun-calls" REAL_GIT
export SKIP_BUILD=1 API_ORIGIN=https://new.example LEDGER_MIGRATIONS="$tmp/migrations"

cp -R "$(dirname "${BASH_SOURCE[0]}")/../../packages/ledger/drizzle-ledger" "$LEDGER_MIGRATIONS"
cp "$LEDGER_MIGRATIONS/breaking.json" "$tmp/breaking.json"
LATEST="$(jq '.entries | length' "$LEDGER_MIGRATIONS/meta/_journal.json")"
FIXTURE="$(printf '%04d' "$LATEST")_fixture"
export APPLIED="$LATEST"
jq --arg tag "$FIXTURE" --argjson idx "$LATEST" '.entries += [{idx: $idx, version: "7", when: 0, tag: $tag, breakpoints: true}]' \
  "$LEDGER_MIGRATIONS/meta/_journal.json" >"$tmp/journal"
mv "$tmp/journal" "$LEDGER_MIGRATIONS/meta/_journal.json"

jq -n '{
  ServiceUrl: "ledger.example.invalid",
  SourceConfiguration: {
    AutoDeploymentsEnabled: false,
    AuthenticationConfiguration: {AccessRoleArn: "arn:aws:iam::000000000000:role/access"},
    ImageRepository: {
      ImageIdentifier: "000000000000.dkr.ecr.us-east-2.amazonaws.com/avazal-ledger:old",
      ImageRepositoryType: "ECR",
      ImageConfiguration: {
        Port: "3200", StartCommand: "bun old.js",
        RuntimeEnvironmentSecrets: {},
        RuntimeEnvironmentVariables: {API_ORIGIN: "https://old.example", AWS_REGION: "us-east-2"}
      }
    }
  },
  HealthCheckConfiguration: {Protocol: "TCP", Path: "/", Interval: 10, Timeout: 2, HealthyThreshold: 1, UnhealthyThreshold: 5}
}' >"$ORIGINAL"

cat >"$tmp/aws" <<'AWS'
#!/usr/bin/env bash
set -euo pipefail
[ "$1 $2" = '--region us-east-2' ]
shift 2
case "$1 $2" in
  'sts get-caller-identity') echo 000000000000 ;;
  'apprunner list-services') echo arn:aws:apprunner:us-east-2:000000000000:service/avazal-ledger/x ;;
  'apprunner describe-service')
    path="$(sed -n 's/.*--query Service\([^ ]*\) .*/\1/p' <<<"$*")"
    jq -r ".${path#.}" "$STATE"
    ;;
  'apprunner update-service')
    shift 2
    while [ $# -gt 0 ]; do
      case "$1" in
        --source-configuration) jq --argjson v "$2" '.SourceConfiguration = $v' "$STATE" >"$STATE.next" ;;
        --health-check-configuration) jq --argjson v "$2" '.HealthCheckConfiguration = $v' "$STATE.next" >"$STATE" ;;
      esac
      shift
    done
    jq -c . "$STATE" >>"$STATE.history"
    echo "op-$(wc -l <"$STATE.history" | tr -d ' ')"
    ;;
  'apprunner list-operations') echo SUCCEEDED ;;
  'logs describe-log-groups') echo '' ;;
  'ecr get-lifecycle-policy') exit 254 ;;
  'ecr put-lifecycle-policy' | 'ecr describe-images') echo '{}' ;;
  'ssm get-parameters-by-path') echo '[]' ;;
  'ssm get-parameter') echo postgres://migrator@db.example.invalid/ledger ;;
  *) exit 97 ;;
esac
AWS

cat >"$tmp/curl" <<'CURL'
#!/usr/bin/env bash
[ "$(jq -cS . "$STATE")" = "$(jq -cS . "$ORIGINAL")" ] || exit 22
echo '{"ok":true,"revision":"old"}'
CURL

cat >"$tmp/git" <<'GIT'
#!/usr/bin/env bash
if [ "$3" = show ] && [[ $4 == *:apps/ledger-api/Dockerfile ]]; then
  echo 'CMD ["bun", "new.js"]'
  exit 0
fi
exec "$REAL_GIT" "$@"
GIT

cat >"$tmp/psql" <<'PSQL'
#!/usr/bin/env bash
case "$*" in
  *to_regclass*) if [ "$APPLIED" = 0 ]; then echo t; else echo f; fi ;;
  *count*) echo "$APPLIED" ;;
  *) exit 97 ;;
esac
PSQL

cat >"$tmp/bun" <<'BUN'
#!/usr/bin/env bash
case "$1" in
  -e) echo "migrate $MIGRATIONS_FOLDER" >>"$BUN_CALLS" ;;
  run)
    [ -e "$STATE.history" ] && echo "reproject after update" >>"$BUN_CALLS" || echo "$* as $DATABASE_URL" >>"$BUN_CALLS"
    [ "${REPROJECT_FAILS:-}" != 1 ]
    ;;
  *) echo "$1" >>"$BUN_CALLS" ;;
esac
BUN
printf '#!/usr/bin/env bash\n' >"$tmp/sleep"
chmod +x "$tmp/aws" "$tmp/curl" "$tmp/git" "$tmp/psql" "$tmp/bun" "$tmp/sleep"

fail_test() {
  printf '%s:\n%s\n' "$1" "$output" >&2
  exit 1
}

deploy() {
  cp "$ORIGINAL" "$STATE"
  rm -f "$STATE.history" "$BUN_CALLS"
  if output="$(REVISION="${1:-new}" bash "$script" 2>&1)"; then
    fail_test 'Expected the deploy to fail'
  fi
}

with_migration() {
  printf '%s\n' "$1" >"$LEDGER_MIGRATIONS/$FIXTURE.sql"
}

assert_migrated_and_restored() {
  [ "$(grep -v '^install$' "$BUN_CALLS")" = "migrate $LEDGER_MIGRATIONS
run --cwd packages/ledger db:reproject as postgres://migrator@db.example.invalid/ledger" ] \
    || fail_test "$1: the migrator did not run the classified directory, then re-project as the migrator before the update"
  [ "$(jq -cS . "$STATE")" = "$(jq -cS . "$ORIGINAL")" ] || fail_test "$1: the previous configuration was not restored"
  [[ $output == *'rolled back to old'* ]] || fail_test "$1: the rollback was not verified healthy"
}

while IFS= read -r sql; do
  with_migration "$sql"
  deploy
  [[ $output == *'refusing non-additive ledger migrations'* ]] || fail_test "Not refused: $sql"
  if [ -e "$BUN_CALLS" ] || [ -e "$STATE.history" ]; then
    fail_test "A refused migration still migrated or updated the service: $sql"
  fi
done <<'SQL'
ALTER TABLE "ledger"."edges" DROP COLUMN "until_seq";
ALTER TABLE ledger.edges DROP COLUMN until_seq;
ALTER TABLE "ledger".edges DROP COLUMN IF EXISTS "until_seq";
DROP TABLE "ledger"."edges";
DROP INDEX "ledger"."edges_rejected_pair_idx";
DROP TYPE ledger.tier;
ALTER TABLE "ledger"."edges" DROP CONSTRAINT "edges_range_check";
ALTER TABLE "ledger"."edges" ADD COLUMN "note" text, DROP COLUMN "seq";
ALTER TABLE "ledger"."edges" ADD COLUMN "note" text NOT NULL;
ALTER TABLE "ledger"."edges" ALTER COLUMN "seq" TYPE text;
ALTER TABLE "ledger"."edges" RENAME COLUMN "seq" TO "position";
TRUNCATE "ledger"."edges";
DELETE FROM "ledger"."edges";
UPDATE "ledger"."edges" SET "tier" = 'rejected';
CREATE TABLE "ledger"."notes" ("id" text); DROP TABLE "ledger"."edges";
CREATE OR REPLACE FUNCTION "ledger"."f"() RETURNS int LANGUAGE sql AS $$ select 1 $$;
SQL

while IFS= read -r sql; do
  with_migration "$sql"
  deploy
  assert_migrated_and_restored "Additive: $sql"
done <<'SQL'
ALTER TABLE "ledger"."edges" ADD COLUMN "note" text;
ALTER TABLE ledger.edges ADD COLUMN note text NOT NULL DEFAULT '', ADD CONSTRAINT "edges_note_fk" FOREIGN KEY ("org_id","note") REFERENCES "ledger"."notes"("org_id","id") ON DELETE cascade ON UPDATE no action;
CREATE TABLE "ledger"."notes" ("id" text PRIMARY KEY, "org_id" text NOT NULL);--> statement-breakpoint CREATE INDEX "notes_org_idx" ON "ledger"."notes" USING btree ("org_id");
CREATE FUNCTION "ledger"."f"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN DELETE FROM "ledger"."notes"; RETURN NULL; END; $$;
SQL

with_migration 'DROP TABLE "ledger"."edges";'
jq --arg tag "$FIXTURE" '.[$tag] = "fixture"' "$tmp/breaking.json" >"$LEDGER_MIGRATIONS/breaking.json"
deploy
assert_migrated_and_restored 'A migration accepted in breaking.json'

echo '{}' >"$LEDGER_MIGRATIONS/breaking.json"
APPLIED=0 deploy
[[ $output == *'fresh ledger schema'* ]] || fail_test 'A fresh database was not migrated through every migration'
assert_migrated_and_restored 'A fresh bootstrap through every migration, with nothing accepted'

with_migration 'ALTER TABLE "ledger"."edges" ADD COLUMN "note" text;'
APPLIED=7 deploy
[[ $output == *'0007_intake'* && $output == *'refusing non-additive'* ]] || fail_test 'A database before 0007 did not refuse its NOT NULL columns once unaccepted'
cp "$tmp/breaking.json" "$LEDGER_MIGRATIONS/breaking.json"
APPLIED=7 deploy
assert_migrated_and_restored 'A database before 0007, with 0007 accepted'

deploy
jq -e '.SourceConfiguration.ImageRepository.ImageConfiguration.StartCommand == "bun new.js"
  and .SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.API_ORIGIN == "https://new.example"
  and .HealthCheckConfiguration.Path == "/healthz"' <<<"$(head -n 1 "$STATE.history")" >/dev/null \
  || fail_test 'The deploy did not change the command, origin and health check'
assert_migrated_and_restored 'A new image'

deploy old
[[ $(head -n 1 "$STATE.history") == *'bun new.js'* ]] || fail_test 'The same-image redeploy did not change the configuration'
assert_migrated_and_restored 'A same-image redeploy'

REPROJECT_FAILS=1 deploy
[[ $output == *'ledger migrations failed'* ]] || fail_test 'A failed re-projection did not stop the deploy'
[ ! -e "$STATE.history" ] || fail_test 'A failed re-projection still updated the service'

echo 'non-additive ledger migrations are refused before any change; links are re-projected after migrating and before the update; a failed deploy, new image or not, restores the previous configuration'
