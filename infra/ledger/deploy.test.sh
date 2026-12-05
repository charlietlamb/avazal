#!/usr/bin/env bash
set -euo pipefail

script="$(dirname "${BASH_SOURCE[0]}")/deploy.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
REAL_GIT="$(command -v git)"
export PATH="$tmp:$PATH" AWS_REGION=us-east-2 STATE="$tmp/service.json" BUN_CALLS="$tmp/bun-calls" REAL_GIT
export REVISION=new SKIP_BUILD=1 API_ORIGIN=https://new.example LEDGER_MIGRATIONS="$tmp/migrations"

cp -R "$(dirname "${BASH_SOURCE[0]}")/../../packages/ledger/drizzle-ledger" "$LEDGER_MIGRATIONS"
jq '.entries += [{idx: 7, version: "7", when: 0, tag: "0007_fixture", breakpoints: true}]' \
  "$LEDGER_MIGRATIONS/meta/_journal.json" >"$tmp/journal" && mv "$tmp/journal" "$LEDGER_MIGRATIONS/meta/_journal.json"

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
}' >"$STATE"
cp "$STATE" "$tmp/original.json"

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
tag="$(jq -r .SourceConfiguration.ImageRepository.ImageIdentifier "$STATE")"
[ "${tag##*:}" = old ] || exit 22
echo '{"ok":true,"revision":"old"}'
CURL

cat >"$tmp/git" <<'GIT'
#!/usr/bin/env bash
if [ "$3" = show ] && [ "$4" = new:apps/ledger-api/Dockerfile ]; then
  echo 'CMD ["bun", "new.js"]'
  exit 0
fi
exec "$REAL_GIT" "$@"
GIT

cat >"$tmp/psql" <<'PSQL'
#!/usr/bin/env bash
case "$*" in
  *to_regclass*) echo f ;;
  *count*) echo 7 ;;
  *) exit 97 ;;
esac
PSQL

printf '#!/usr/bin/env bash\necho "$*" >>"$BUN_CALLS"\n' >"$tmp/bun"
printf '#!/usr/bin/env bash\n' >"$tmp/sleep"
chmod +x "$tmp/aws" "$tmp/curl" "$tmp/git" "$tmp/psql" "$tmp/bun" "$tmp/sleep"

deploy_with() {
  echo "$1" >"$LEDGER_MIGRATIONS/0007_fixture.sql"
  cp "$tmp/original.json" "$STATE"
  rm -f "$STATE.history" "$BUN_CALLS"
  if output="$(bash "$script" 2>&1)"; then
    printf 'Expected the deploy to fail:\n%s\n' "$output" >&2
    exit 1
  fi
}

deploy_with 'ALTER TABLE "ledger"."edges" DROP COLUMN "until_seq";'
[[ $output == *'0007_fixture is contract'* ]] || { printf 'The destructive migration was not refused:\n%s\n' "$output" >&2; exit 1; }
if [ -e "$BUN_CALLS" ] || [ -e "$STATE.history" ]; then
  printf 'A refused migration still migrated or updated the service:\n%s\n' "$output" >&2
  exit 1
fi

deploy_with 'ALTER TABLE "ledger"."edges" ADD COLUMN "note" text;'
grep -q 'db:migrate' "$BUN_CALLS" || { printf 'The additive migration did not run:\n%s\n' "$output" >&2; exit 1; }

deployed="$(head -n 1 "$STATE.history")"
jq -e '.SourceConfiguration.ImageRepository.ImageConfiguration.StartCommand == "bun new.js"
  and .SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.API_ORIGIN == "https://new.example"
  and .HealthCheckConfiguration.Path == "/healthz"' <<<"$deployed" >/dev/null \
  || { printf 'The deploy did not change the command, origin and health check:\n%s\n' "$deployed" >&2; exit 1; }

if [ "$(jq -cS . "$STATE")" != "$(jq -cS . "$tmp/original.json")" ]; then
  printf 'Rollback did not restore the previous configuration:\n' >&2
  diff <(jq -S . "$tmp/original.json") <(jq -S . "$STATE") >&2 || true
  exit 1
fi
[[ $output == *'rolled back to old'* ]] || { printf 'Rollback was not verified healthy:\n%s\n' "$output" >&2; exit 1; }

echo 'a destructive ledger migration is refused before any change; rollback restores the previous image, command, origin and health check'
