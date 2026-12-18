#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
target="$root/.env.self-host"
stack=${STACK_NAME:-avazal-self-host}
if [ ! -f "$target" ]; then
  printf '%s\n' 'Run infra/self-host/init.sh first.' >&2
  exit 1
fi

setting() {
  sed -n "s/^$1=//p" "$target" | tail -n 1
}

region=${AWS_REGION:-$(setting AWS_REGION)}
aws cloudformation deploy \
  --region "$region" \
  --stack-name "$stack" \
  --template-file "$root/infra/self-host/aws.yml" \
  --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides "SiteOrigin=$(setting SITE_ORIGIN)" "CreateAccessKey=${CREATE_ACCESS_KEY:-false}"

umask 077
outputs=$(mktemp "$target.outputs.XXXXXX")
updated=$(mktemp "$target.XXXXXX")
trap 'rm -f "$outputs" "$updated"' EXIT
aws cloudformation describe-stacks \
  --region "$region" \
  --stack-name "$stack" \
  --query 'Stacks[0].Outputs[].[Description,OutputValue]' \
  --output text > "$outputs"
awk -F '\t' '
  NR == FNR { if ($1 ~ /^[A-Z][A-Z0-9_]*$/) { value[$1] = $2; order[++count] = $1 } next }
  { key = $0; sub(/=.*/, "", key) }
  key in value { print key "=" value[key]; written[key] = 1; next }
  { print }
  END { for (i = 1; i <= count; i++) if (!(order[i] in written)) print order[i] "=" value[order[i]] }
' "$outputs" "$target" > "$updated"
mv "$updated" "$target"
printf 'Wrote the %s stack outputs to .env.self-host.\n' "$stack"
