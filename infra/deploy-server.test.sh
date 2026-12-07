#!/usr/bin/env bash
set -euo pipefail

script="$(dirname "${BASH_SOURCE[0]}")/deploy-server.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
REAL_GIT="$(command -v git)"
export PATH="$tmp:$PATH" AWS_REGION=us-east-2 STATE="$tmp/service.json" ORIGINAL="$tmp/original.json" BUN_CALLS="$tmp/bun-calls" REAL_GIT
export SKIP_BUILD=1 SKIP_SECRETS=1 LEDGER_MIGRATIONS="$tmp/migrations"
WORKSPACE_APPLIED="$(jq '.entries | length' "$(dirname "${BASH_SOURCE[0]}")/../packages/db/drizzle/meta/_journal.json")"
export WORKSPACE_APPLIED

cp -R "$(dirname "${BASH_SOURCE[0]}")/../packages/ledger/drizzle-ledger" "$LEDGER_MIGRATIONS"
cp "$LEDGER_MIGRATIONS/breaking.json" "$tmp/breaking.json"
LATEST="$(jq '.entries | length' "$LEDGER_MIGRATIONS/meta/_journal.json")"
FIXTURE="$(printf '%04d' "$LATEST")_fixture"
export APPLIED="$LATEST"
jq --arg tag "$FIXTURE" --argjson idx "$LATEST" '.entries += [{idx: $idx, version: "7", when: 0, tag: $tag, breakpoints: true}]' \
  "$LEDGER_MIGRATIONS/meta/_journal.json" >"$tmp/journal"
mv "$tmp/journal" "$LEDGER_MIGRATIONS/meta/_journal.json"

jq -n '{
  SourceConfiguration: {
    ImageRepository: {
      ImageIdentifier: "000000000000.dkr.ecr.us-east-2.amazonaws.com/avazal-server:old",
      ImageRepositoryType: "ECR",
      ImageConfiguration: {Port: "3003", StartCommand: "bun old.js", RuntimeEnvironmentSecrets: {RETIRED: "arn:aws:ssm:us-east-2:000000000000:parameter/avazal/server/core/RETIRED", ROUTINE: "arn:aws:secretsmanager:us-east-2:000000000000:secret:routine"},
        RuntimeEnvironmentVariables: {CONTEXT_API_KEY: "plain", PORT: "3003"}}
    }
  },
  HealthCheckConfiguration: {Protocol: "TCP", Path: "/", Interval: 10, Timeout: 2, HealthyThreshold: 1, UnhealthyThreshold: 5},
  InstanceConfiguration: {Cpu: "512", Memory: "1024", InstanceRoleArn: "arn:aws:iam::000000000000:role/server"}
}' >"$ORIGINAL"

cat >"$tmp/aws" <<'AWS'
#!/usr/bin/env bash
set -euo pipefail
[ "$1 $2" = '--region us-east-2' ]
shift 2
arg() {
  local flag="$1"
  shift
  while [ $# -gt 1 ]; do
    [ "$1" != "$flag" ] || { echo "$2"; return; }
    shift
  done
}
stored() {
  find "$SSM_STORE$1" -maxdepth 1 -type f ! -name '*.tag' 2>/dev/null | sed "s|^$SSM_STORE||" | sort
}
case "$1 $2" in
  'sts get-caller-identity') echo 000000000000 ;;
  'apprunner list-services') echo arn:aws:apprunner:us-east-2:000000000000:service/avazal-server/x ;;
  'apprunner describe-service')
    if [[ $* == *'--query Service.Status '* ]] && [ -n "${BUSY_POLLS:-}" ] && [ "$(wc -l <"$BUSY_POLLS")" -lt 2 ]; then
      echo busy >>"$BUSY_POLLS"
      echo OPERATION_IN_PROGRESS
      exit 0
    fi
    path="$(sed -n 's/.*--query Service\([^ ]*\) .*/\1/p' <<<"$*")"
    jq -r ".${path#.}" "$STATE"
    ;;
  'apprunner update-service')
    cp "$STATE" "$STATE.before"
    shift 2
    while [ $# -gt 0 ]; do
      case "$1" in
        --source-configuration) jq --argjson v "$2" '.SourceConfiguration = $v' "$STATE" >"$STATE.next" ;;
        --health-check-configuration) jq --argjson v "$2" '.HealthCheckConfiguration = $v' "$STATE.next" >"$STATE" ;;
        --instance-configuration) jq --argjson v "$2" '.InstanceConfiguration = $v' "$STATE" >"$STATE.next" && mv "$STATE.next" "$STATE" ;;
      esac
      shift
    done
    if [ "${UPDATE_NOOP:-}" = 1 ]; then
      cp "$STATE.before" "$STATE"
      echo None
      exit 0
    fi
    jq -c . "$STATE" >>"$STATE.history"
    echo "op-$(wc -l <"$STATE.history" | tr -d ' ')"
    ;;
  'apprunner list-operations') echo SUCCEEDED ;;
  'apprunner describe-auto-scaling-configuration') echo 2 ;;
  'logs filter-log-events')
    [[ $* == *'--log-group-name /aws/apprunner/avazal-server/x/application '* ]] || exit 98
    [ -n "${LIVE_POLLS:-}" ] || exit 0
    echo poll >>"$LIVE_POLLS"
    if [ -n "${LIVE_STUCK:-}" ] || [ "$(wc -l <"$LIVE_POLLS")" -lt 3 ]; then
      printf 'instance/a\tinstance/b\tinstance/a\tinstance/c\n'
    else
      printf 'instance/c\n'
    fi
    ;;
  'kms describe-key') echo arn:aws:kms:us-east-2:000000000000:key/data ;;
  'logs describe-log-groups') echo '' ;;
  'ecr get-lifecycle-policy') exit 254 ;;
  'ecr put-lifecycle-policy' | 'ecr describe-images') echo '{}' ;;
  'ssm get-parameters-by-path')
    if [ -n "${SSM_STORE:-}" ]; then
      stored "$(arg --path "$@")" | paste -sd '\t' -
    elif [[ $* == *avazal/ledger/* ]]; then
      echo '[{"name":"/avazal/ledger/DATABASE_URL","arn":"arn:ledger-db"},{"name":"/avazal/ledger/LEDGER_CURSOR_KEY","arn":"arn:cursor"},{"name":"/avazal/ledger/BETTER_AUTH_SECRET","arn":"arn:auth"},{"name":"/avazal/ledger/GITHUB_CLIENT_ID","arn":"arn:github-client"},{"name":"/avazal/ledger/GITHUB_CLIENT_SECRET","arn":"arn:github-secret"},{"name":"/avazal/ledger/LEDGER_GITHUB_CLIENT_SECRET","arn":"arn:github-secret-managed"}]'
    else
      echo '[{"name":"/avazal/server/core/DATABASE_URL","arn":"arn:server-db"},{"name":"/avazal/server/core/CONTEXT_API_KEY","arn":"arn:context"}]'
    fi
    ;;
  'ssm get-parameter')
    if [ -z "${SSM_STORE:-}" ]; then
      echo postgres://migrator@db.example.invalid/ledger
    else
      [ -f "$SSM_STORE$(arg --name "$@")" ] || exit 254
      jq -Rs . "$SSM_STORE$(arg --name "$@")"
    fi
    ;;
  'ssm put-parameter')
    name="$(arg --name "$@")" value="$(arg --value "$@")"
    mkdir -p "$SSM_STORE${name%/*}"
    cp "${value#file://}" "$SSM_STORE$name"
    echo "put $name" >>"$SSM_STORE.log"
    ;;
  'ssm add-tags-to-resource')
    name="$(arg --resource-id "$@")" tags="$(arg --tags "$@")"
    printf '%s' "${tags#*,Value=}" >"$SSM_STORE$name.tag"
    echo "tag $name ${tags#*,Value=}" >>"$SSM_STORE.log"
    ;;
  'ssm list-tags-for-resource') cat "$SSM_STORE$(arg --resource-id "$@").tag" 2>/dev/null || echo None ;;
  'ssm delete-parameter')
    rm "$SSM_STORE$(arg --name "$@")" "$SSM_STORE$(arg --name "$@").tag" 2>/dev/null || true
    echo "delete $(arg --name "$@")" >>"$SSM_STORE.log"
    ;;
  *) exit 97 ;;
esac
AWS

cat >"$tmp/curl" <<'CURL'
#!/usr/bin/env bash
echo '{"ok":true,"revision":"old","ledger":{"ok":true,"revision":"old"}}'
CURL

cat >"$tmp/git" <<'GIT'
#!/usr/bin/env bash
if [ "$3" = show ] && [[ $4 == new:apps/server/Dockerfile ]]; then
  echo 'CMD ["bun", "new.js"]'
  exit 0
fi
exec "$REAL_GIT" "$@"
GIT

cat >"$tmp/psql" <<'PSQL'
#!/usr/bin/env bash
case "$*" in
  *__ledger_migrations*to_regclass* | *to_regclass*__ledger_migrations*) if [ "$APPLIED" = 0 ]; then echo t; else echo f; fi ;;
  *__ledger_migrations*) echo "$APPLIED" ;;
  *to_regclass*) echo f ;;
  *count*) echo "$WORKSPACE_APPLIED" ;;
  *) exit 97 ;;
esac
PSQL

cat >"$tmp/bun" <<'BUN'
#!/usr/bin/env bash
case "$1" in
  -e) echo "migrate $(jq -r '.entries[-1].tag' "$MIGRATIONS_FOLDER/meta/_journal.json")" >>"$BUN_CALLS" ;;
  *infisical-export.ts)
    while IFS=$'\t' read -r key folder; do
      cp "$INFISICAL_FIXTURE/$key" "$2/$key"
      printf '%s\t%s\n' "$key" "$folder"
    done <"$INFISICAL_FIXTURE/listing"
    ;;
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
  if output="$(REVISION=new bash "$script" 2>&1)"; then
    fail_test 'Expected the deploy to fail'
  fi
}

with_migration() {
  printf '%s\n' "$1" >"$LEDGER_MIGRATIONS/$FIXTURE.sql"
}

assert_migrated_and_rolled_back() {
  [ "$(grep -v '^install$' "$BUN_CALLS")" = "migrate $FIXTURE
run --cwd packages/ledger db:reproject as postgres://migrator@db.example.invalid/ledger" ] \
    || fail_test "$1: the migrator did not run the ledger journal, then re-project as the migrator before the update"
  [ "$(jq -r .SourceConfiguration.ImageRepository.ImageIdentifier "$STATE")" = \
    "$(jq -r .SourceConfiguration.ImageRepository.ImageIdentifier "$ORIGINAL")" ] \
    || fail_test "$1: the previous image was not restored"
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
DROP TABLE "ledger"."edges";
DROP INDEX "ledger"."edges_rejected_pair_idx";
ALTER TABLE "ledger"."edges" ADD COLUMN "note" text, DROP COLUMN "seq";
ALTER TABLE "ledger"."edges" ADD COLUMN "note" text NOT NULL;
ALTER TABLE "ledger"."edges" RENAME COLUMN "seq" TO "position";
UPDATE "ledger"."edges" SET "tier" = 'rejected';
CREATE OR REPLACE FUNCTION "ledger"."f"() RETURNS int LANGUAGE sql AS $$ select 1 $$;
SQL

while IFS= read -r sql; do
  with_migration "$sql"
  deploy
  assert_migrated_and_rolled_back "Additive: $sql"
done <<'SQL'
ALTER TABLE "ledger"."edges" ADD COLUMN "note" text;
CREATE TABLE "ledger"."notes" ("id" text PRIMARY KEY, "org_id" text NOT NULL);--> statement-breakpoint CREATE INDEX "notes_org_idx" ON "ledger"."notes" USING btree ("org_id");
SQL

jq --arg tag "$FIXTURE" '.[$tag] = "fixture"' "$tmp/breaking.json" >"$LEDGER_MIGRATIONS/breaking.json"
with_migration 'ALTER TABLE "ledger"."sources" DROP COLUMN "kind";'
deploy
assert_migrated_and_rolled_back 'A required column drop accepted in breaking.json'

reproject="run --cwd packages/ledger db:reproject as postgres://migrator@db.example.invalid/ledger"
for sql in 'DROP TABLE "ledger"."edges";' 'ALTER TABLE "ledger"."sources" DROP COLUMN "retired_at";'; do
  with_migration "$sql"
  deploy
  [ "$(grep -v '^install$' "$BUN_CALLS")" = "$reproject" ] || fail_test "An accepted drop ran while the previous revision still served: $sql"
  cp "$ORIGINAL" "$STATE"
  rm -f "$STATE.history" "$BUN_CALLS"
  output="$(UPDATE_NOOP=1 REVISION=old bash "$script" 2>&1)" || fail_test "Deploying an accepted drop failed: $sql"
  [ "$(grep -v '^install$' "$BUN_CALLS")" = "$reproject
migrate $FIXTURE" ] || fail_test "An accepted drop did not wait for the new revision to serve: $sql"
done

echo '{}' >"$LEDGER_MIGRATIONS/breaking.json"
APPLIED=0 deploy
[[ $output == *'fresh ledger schema'* ]] || fail_test 'A fresh database was not migrated through every migration'
assert_migrated_and_rolled_back 'A fresh ledger schema through every migration'

cp "$tmp/breaking.json" "$LEDGER_MIGRATIONS/breaking.json"
with_migration 'ALTER TABLE "ledger"."edges" ADD COLUMN "note" text;'
deploy
jq -e '.SourceConfiguration.ImageRepository.ImageConfiguration
  | .StartCommand == "bun new.js"
    and .RuntimeEnvironmentVariables.LEDGER_DATA_KMS_ROLE_ARN == "arn:aws:iam::000000000000:role/avazal-ledger-keys"
    and .RuntimeEnvironmentSecrets == {DATABASE_URL: "arn:server-db", CONTEXT_API_KEY: "arn:context", LEDGER_DATABASE_URL: "arn:ledger-db", LEDGER_CURSOR_KEY: "arn:cursor",
      LEDGER_GITHUB_CLIENT_ID: "arn:github-client", LEDGER_GITHUB_CLIENT_SECRET: "arn:github-secret-managed", ROUTINE: "arn:aws:secretsmanager:us-east-2:000000000000:secret:routine"}
    and .RuntimeEnvironmentVariables.PORT == "3003" and (.RuntimeEnvironmentVariables | has("CONTEXT_API_KEY") | not)' \
  <<<"$(head -n 1 "$STATE.history")" >/dev/null \
  || fail_test 'The update did not carry the start command, the ledger KMS role and the current secret parameters in place of retired ones and plain variables'
jq -e '.InstanceConfiguration == {Cpu: "1024", Memory: "2048", InstanceRoleArn: "arn:aws:iam::000000000000:role/server"}' \
  <<<"$(head -n 1 "$STATE.history")" >/dev/null \
  || fail_test 'The update did not size the service for both APIs or kept the wrong instance role'
[[ $output == *'not healthy on https://api.avazal.com at new'* ]] || fail_test 'The deploy did not check the new revision'
assert_migrated_and_rolled_back 'A new image'

for ahead in "APPLIED=$((LATEST + 2))" "WORKSPACE_APPLIED=$((WORKSPACE_APPLIED + 1))"; do
  cp "$ORIGINAL" "$STATE"
  rm -f "$STATE.history" "$BUN_CALLS"
  if output="$(env "$ahead" REVISION=new SKIP_MIGRATE=1 bash "$script" 2>&1)"; then
    fail_test "A database ahead of the journal ($ahead) was deployed"
  fi
  [[ $output == *'the database is ahead of the image'* ]] || fail_test "Not refused as ahead: $ahead"
  if [ -e "$BUN_CALLS" ] || [ -e "$STATE.history" ]; then
    fail_test "A database ahead of the journal still migrated or updated the service: $ahead"
  fi
done

REPROJECT_FAILS=1 deploy
[[ $output == *'ledger migrations failed'* ]] || fail_test 'A failed re-projection did not stop the deploy'
[ ! -e "$STATE.history" ] || fail_test 'A failed re-projection still updated the service'

cp "$ORIGINAL" "$STATE"
rm -f "$STATE.history" "$BUN_CALLS"
: >"$tmp/busy"
output="$(BUSY_POLLS="$tmp/busy" UPDATE_NOOP=1 REVISION=old bash "$script" 2>&1)" || fail_test 'Redeploying the serving image failed when App Runner started no update'
[[ $output == *'deployed old'* ]] || fail_test 'Redeploying the serving image was not checked and reported as deployed'
[ "$(wc -l <"$tmp/busy")" -eq 2 ] || fail_test 'The update did not wait for the running App Runner operation to finish'

cp "$ORIGINAL" "$STATE"
rm -f "$STATE.history" "$BUN_CALLS"
: >"$tmp/live"
output="$(LIVE_POLLS="$tmp/live" UPDATE_NOOP=1 REVISION=old bash "$script" 2>&1)" || fail_test 'Deploying behind retiring instances failed'
[ "$(wc -l <"$tmp/live")" -eq 3 ] || fail_test 'The update did not wait until no more instances logged than App Runner may run'
[[ $output == *'3 instances still logging (max 2)'* ]] || fail_test 'The wait for retiring instances was not logged'

cp "$ORIGINAL" "$STATE"
rm -f "$STATE.history" "$BUN_CALLS"
: >"$tmp/live"
output="$(LIVE_POLLS="$tmp/live" LIVE_STUCK=1 INSTANCE_ROOM_WAIT=60 UPDATE_NOOP=1 REVISION=old bash "$script" 2>&1)" \
  || fail_test 'Deploying behind instances that never retire failed'
[[ $output == *'deploying anyway'* && $output == *'deployed old'* ]] || fail_test 'The wait for retiring instances did not give up and deploy'

UPDATE_NOOP=1 deploy
[[ $output == *'App Runner kept serving old; no rollback needed'* && $output != *'rollback operation did not succeed'* ]] \
  || fail_test 'A rollback to the image App Runner already restored did not finish at once'

SKIP_SECRETS=0 GITHUB_ACTIONS=true deploy
[[ $output == *'INFISICAL_CLIENT_ID and INFISICAL_CLIENT_SECRET are not set'* ]] || fail_test 'A deploy without the Infisical identity did not say so'
if [ -e "$BUN_CALLS" ] || [ -e "$STATE.history" ]; then
  fail_test 'A deploy that could not sync secrets still migrated or updated the service'
fi

sync="$(dirname "$script")/infisical-to-ssm.sh"
export SSM_STORE="$tmp/ssm" INFISICAL_FIXTURE="$tmp/infisical" INFISICAL_TOKEN=token
core="$SSM_STORE/avazal/server/core" ledger="$SSM_STORE/avazal/ledger"

stage() {
  rm -rf "$SSM_STORE" "$SSM_STORE.log" "$INFISICAL_FIXTURE"
  mkdir -p "$core" "$ledger" "$INFISICAL_FIXTURE"
  printf old >"$core/CONTEXT_API_KEY" && printf infisical:prod/context >"$core/CONTEXT_API_KEY.tag"
  printf same >"$core/AXIOM_TOKEN" && printf infisical:prod/observability >"$core/AXIOM_TOKEN.tag"
  printf gone >"$core/GONE" && printf infisical:prod/ai >"$core/GONE.tag"
  printf legacy >"$core/LEGACY" && printf arn:aws:secretsmanager:legacy >"$core/LEGACY.tag"
  printf generated >"$ledger/DATABASE_URL"
  printf 'CONTEXT_API_KEY\tcontext\nAXIOM_TOKEN\tobservability\nLEDGER_GITHUB_CLIENT_ID\tledger\nAWS_ACCESS_KEY_ID\tapp\nWORKER_ENABLED\tapp\nEMPTY\temail\n' \
    >"$INFISICAL_FIXTURE/listing"
  printf new-context >"$INFISICAL_FIXTURE/CONTEXT_API_KEY"
  printf same >"$INFISICAL_FIXTURE/AXIOM_TOKEN"
  printf ledger-github >"$INFISICAL_FIXTURE/LEDGER_GITHUB_CLIENT_ID"
  printf operator-key >"$INFISICAL_FIXTURE/AWS_ACCESS_KEY_ID"
  printf false >"$INFISICAL_FIXTURE/WORKER_ENABLED"
  : >"$INFISICAL_FIXTURE/EMPTY"
}

stage
output="$(DRY_RUN=1 bash "$sync" 2>&1)" || fail_test 'A dry run sync failed'
[ ! -e "$SSM_STORE.log" ] && [ "$(cat "$core/CONTEXT_API_KEY")" = old ] || fail_test 'A dry run sync changed SSM'
[[ $output == *'change: ssm put-parameter --name /avazal/server/core/CONTEXT_API_KEY'* && $output == *'change: ssm delete-parameter --name /avazal/server/core/GONE'* ]] \
  || fail_test 'A dry run sync did not plan the changes'

stage
output="$(bash "$sync" 2>&1)" || fail_test 'The sync failed'
[ "$(cat "$SSM_STORE.log")" = "put /avazal/server/core/CONTEXT_API_KEY
put /avazal/ledger/LEDGER_GITHUB_CLIENT_ID
tag /avazal/ledger/LEDGER_GITHUB_CLIENT_ID infisical:prod/ledger
delete /avazal/server/core/GONE" ] || fail_test 'The sync did not write only changed values, tag new ones and delete only Infisical-managed leftovers'
[ "$(cat "$core/CONTEXT_API_KEY")" = new-context ] && [ "$(cat "$ledger/LEDGER_GITHUB_CLIENT_ID")" = ledger-github ] \
  || fail_test 'The sync did not store the Infisical values'
[ -e "$core/LEGACY" ] && [ -e "$ledger/DATABASE_URL" ] || fail_test 'The sync deleted parameters it does not manage'
[[ $output == *'/avazal/server/core/LEGACY is not in Infisical prod; kept'* && $output == *'skipping AWS_ACCESS_KEY_ID'* \
  && $output == *'skipping WORKER_ENABLED'* && $output == *'skipping EMPTY from /email: empty'* ]] || fail_test 'The sync did not report what it kept and skipped'
for value in new-context ledger-github operator-key; do
  [[ $output != *"$value"* ]] || fail_test "The sync printed a secret value: $value"
done

stage
output="$(PRUNE_UNMANAGED=1 bash "$sync" 2>&1)" || fail_test 'The sync with PRUNE_UNMANAGED failed'
[ ! -e "$core/LEGACY" ] && [ ! -e "$ledger/DATABASE_URL" ] || fail_test 'PRUNE_UNMANAGED did not delete parameters missing from Infisical'

stage
: >"$INFISICAL_FIXTURE/listing"
if output="$(bash "$sync" 2>&1)"; then
  fail_test 'An empty Infisical read was synced'
fi
[ ! -e "$SSM_STORE.log" ] || fail_test 'An empty Infisical read changed SSM'

echo 'a database ahead of either journal is refused, even with SKIP_MIGRATE; non-additive ledger migrations are refused before any change; ledger links are re-projected before the update; ledger secrets and the ledger KMS role ride along; a failed deploy restores the previous image; secrets sync from Infisical before the deploy, writing only changed values and deleting only Infisical-managed leftovers'
