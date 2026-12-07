#!/usr/bin/env bash
set -euo pipefail
shopt -s inherit_errexit

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/deploy-server.sh"
source "$INFRA/server.sh"

INFISICAL_API="${INFISICAL_API_URL:-https://app.infisical.com/api}"
REPO="${REPO:-charlietlamb/avazal}"
SERVER_IDENTITY="${SERVER_IDENTITY:-avazal-server}"
DEPLOY_IDENTITY="${DEPLOY_IDENTITY:-avazal-deploy}"
PROJECT_ROLE="${PROJECT_ROLE:-viewer}"
GITHUB_OIDC=https://token.actions.githubusercontent.com
VALUES="$(mktemp -d)"
trap 'rm -rf "$VALUES"' EXIT

api() {
  local response status
  response="$(curl -sS -X "$1" "$INFISICAL_API$2" -w '\n%{http_code}' \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' ${3:+--data "$3"})"
  status="${response##*$'\n'}"
  response="${response%$'\n'*}"
  if [ "$status" -ge 400 ]; then
    echo "infisical: $1 $2 returned $status: $(jq -r '.message // .' <<<"$response" 2>/dev/null || echo "$response")" >&2
    return 1
  fi
  echo "$response"
}

token_org() {
  local claims
  claims="$(cut -d. -f2 <<<"$TOKEN" | tr '_-' '/+')"
  while [ $((${#claims} % 4)) -ne 0 ]; do claims="$claims="; done
  base64 --decode <<<"$claims" | jq -r '.organizationId // empty'
}

secret_value() {
  local ref="$1" value key
  case "$ref" in
    arn:aws:secretsmanager:*)
      value="$(aws_ secretsmanager get-secret-value --secret-id "$(cut -d: -f1-7 <<<"$ref")" \
        --query SecretString --output text)" || return 1
      key="$(cut -d: -f8 <<<"$ref")"
      [ -z "$key" ] || value="$(jq -r --arg key "$key" '.[$key] // empty' <<<"$value")" || return 1
      ;;
    *)
      value="$(aws_ ssm get-parameter --name "${ref#arn:*:parameter}" --with-decryption \
        --query Parameter.Value --output text)" || return 1
      ;;
  esac
  printf %s "$value"
}

copy_secret() {
  local name="$1" ref="$2" folder value
  case "$name" in
    LEDGER_MIGRATOR_*) folder=/deploy ;;
    LEDGER_*) folder=/ledger ;;
    *) folder=/app ;;
  esac
  if infisical_secret "$name" "$folder" >/dev/null 2>&1; then
    note "secret $name in $folder"
    return
  fi
  value="$(secret_value "$ref")" && [ -n "$value" ] || fail "could not read $name from $ref"
  printf %s "$value" >"$VALUES/$name"
  infisical_cli secrets set "$name=@$VALUES/$name" --path "$folder" >/dev/null
  note "copied $name to Infisical $INFISICAL_ENV $folder"
}

copy_secrets() {
  local arn folder name ref
  arn="$(service_arn)"
  [ -n "$arn" ] && [ "$arn" != None ] || fail "App Runner service $APP not found"
  for folder in app ledger deploy; do
    infisical_cli secrets folders create --path / --name "$folder" >/dev/null 2>&1 || true
  done
  while read -r name ref <&3; do
    copy_secret "$name" "$ref"
  done 3< <(image_config "$arn" ImageConfiguration.RuntimeEnvironmentSecrets json \
    | jq -r '(. // {}) | to_entries[] | "\(.key) \(.value)"')
  copy_secret LEDGER_MIGRATOR_DATABASE_URL /avazal/ledger-migrator/DATABASE_URL
}

ensure_identity() {
  local name="$1" id
  id="$(api GET "/v2/organizations/$ORG/identity-memberships?search=$name&limit=100" \
    | jq -r --arg name "$name" '[.identityMemberships[].identity | select(.name == $name) | .id][0] // empty')"
  if [ -z "$id" ]; then
    id="$(api POST /v1/identities "$(jq -cn --arg name "$name" --arg org "$ORG" '{name: $name, organizationId: $org}')" \
      | jq -r '.identity.id // empty')"
  fi
  [ -n "$id" ] || fail "could not create the Infisical identity $name"
  note "identity $name $id"
  echo "$id"
}

ensure_auth() {
  local path="$1" body="$2"
  api POST "$path" "$body" >/dev/null 2>&1 || api PATCH "$path" "$body" >/dev/null
}

ensure_membership() {
  local path="/v1/projects/$PROJECT/memberships/identities/$1"
  api POST "$path" "$(jq -cn --arg role "$PROJECT_ROLE" '{role: $role}')" >/dev/null 2>&1 \
    || api PATCH "$path" "$(jq -cn --arg role "$PROJECT_ROLE" '{roles: [{role: $role}]}')" >/dev/null
}

server_auth() {
  jq -cn --arg account "$1" --arg role "arn:aws:iam::$1:role/$TASK_ROLE" \
    '{allowedAccountIds: $account, allowedPrincipalArns: $role}'
}

oidc_subject() {
  local prefix
  prefix="$(gh api "repos/$REPO/actions/oidc/customization/sub" --jq '.sub_claim_prefix // empty' 2>/dev/null)" || true
  echo "${prefix:-repo:$REPO}:ref:refs/heads/main"
}

deploy_auth() {
  jq -cn --arg url "$GITHUB_OIDC" --arg repo "$REPO" --arg subject "$(oidc_subject)" '{
    oidcDiscoveryUrl: $url,
    boundIssuer: $url,
    boundAudiences: ("https://github.com/" + ($repo | split("/")[0])),
    boundSubject: $subject,
    boundClaims: {job_workflow_ref: ($repo + "/.github/workflows/deploy-server.yml@refs/heads/main")}
  }'
}

main() {
  local tool account server deploy
  for tool in aws curl gh infisical jq; do
    command -v "$tool" >/dev/null || fail "$tool is not installed"
  done
  account="$(account_id)" || fail "aws is not signed in"
  gh auth status >/dev/null 2>&1 || fail "gh is not signed in"
  TOKEN="$(infisical user get token --plain 2>/dev/null)" || fail "run infisical login first"
  PROJECT="$(jq -r .workspaceId "$ROOT/.infisical.json")"
  ORG="${INFISICAL_ORG_ID:-$(token_org)}"
  [ -n "$ORG" ] || fail "set INFISICAL_ORG_ID to the organization ID from Infisical Organization Settings"
  copy_secrets
  infisical_secret DATABASE_URL /app >/dev/null || fail "DATABASE_URL is missing from Infisical $INFISICAL_ENV /app"

  server="$(ensure_identity "$SERVER_IDENTITY")"
  ensure_auth "/v1/auth/aws-auth/identities/$server" "$(server_auth "$account")"
  ensure_membership "$server"
  if deploy="$(ensure_identity "$DEPLOY_IDENTITY" 2>"$VALUES/deploy-error")"; then
    cat "$VALUES/deploy-error" >&2
  else
    cat "$VALUES/deploy-error" >&2
    grep -qi limit "$VALUES/deploy-error" || exit 1
    note "Infisical plan has no room for $DEPLOY_IDENTITY; the deploy signs in as $SERVER_IDENTITY through GitHub OIDC"
    deploy="$server"
  fi
  ensure_auth "/v1/auth/oidc-auth/identities/$deploy" "$(deploy_auth)"
  ensure_membership "$deploy"

  gh variable set INFISICAL_MACHINE_IDENTITY_ID --repo "$REPO" --body "$server"
  gh variable set INFISICAL_CI_IDENTITY_ID --repo "$REPO" --body "$deploy"
  note "GitHub variables set on $REPO"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
