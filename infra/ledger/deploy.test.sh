#!/usr/bin/env bash
set -euo pipefail

script="$(dirname "${BASH_SOURCE[0]}")/deploy.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
REAL_GIT="$(command -v git)"
export PATH="$tmp:$PATH" AWS_REGION=us-east-2 STATE="$tmp/service.json" REAL_GIT
export REVISION=new SKIP_BUILD=1 SKIP_MIGRATE=1 API_ORIGIN=https://new.example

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

printf '#!/usr/bin/env bash\n' >"$tmp/sleep"
chmod +x "$tmp/aws" "$tmp/curl" "$tmp/git" "$tmp/sleep"

if output="$(bash "$script" 2>&1)"; then
  printf 'Expected the deploy to fail:\n%s\n' "$output" >&2
  exit 1
fi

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

echo 'rollback restores the previous image, command, origin and health check'
