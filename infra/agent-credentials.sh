#!/usr/bin/env bash
set -euo pipefail

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/deploy-server.sh"
source "$INFRA/server.sh"

AGENT_USER="${AGENT_USER:-hoplite-agent}"
AGENT_POLICY="${AGENT_POLICY:-hoplite-agent-iam}"
INFISICAL_ENV="${INFISICAL_ENV:-prod}"
INFISICAL_FOLDER="${INFISICAL_FOLDER:-aws}"
POWER_USER=arn:aws:iam::aws:policy/PowerUserAccess
KEYS="$(mktemp -d)"
trap 'rm -rf "$KEYS"' EXIT

agent_policy() {
  jq -cn --arg iam "arn:aws:iam::$1" '{
    Version: "2012-10-17",
    Statement: [
      {Sid: "Read", Effect: "Allow", Action: ["iam:Get*", "iam:List*"], Resource: "*"},
      {Sid: "AvazalRoles", Effect: "Allow",
        Resource: [($iam + ":role/avazal-*"), ($iam + ":role/AppRunnerAvazal*")],
        Action: ["iam:CreateRole", "iam:DeleteRole", "iam:TagRole", "iam:UntagRole", "iam:UpdateRole",
          "iam:UpdateAssumeRolePolicy", "iam:PutRolePolicy", "iam:DeleteRolePolicy",
          "iam:AttachRolePolicy", "iam:DetachRolePolicy", "iam:PassRole"]},
      {Sid: "DeployPolicies", Effect: "Allow", Resource: ($iam + ":policy/deploy-avazal-*"),
        Action: ["iam:CreatePolicy", "iam:DeletePolicy", "iam:CreatePolicyVersion",
          "iam:DeletePolicyVersion", "iam:SetDefaultPolicyVersion", "iam:TagPolicy"]},
      {Sid: "CiUser", Effect: "Allow", Resource: ($iam + ":user/avazal-ci"),
        Action: ["iam:AttachUserPolicy", "iam:DetachUserPolicy", "iam:PutUserPolicy", "iam:DeleteUserPolicy"]}
    ]
  }'
}

infisical_() {
  infisical "$@" --env "$INFISICAL_ENV" --silent
}

ensure_user() {
  if aws_ iam get-user --user-name "$AGENT_USER" >/dev/null 2>&1; then
    note "user $AGENT_USER"
    return
  fi
  change iam create-user --user-name "$AGENT_USER" >/dev/null
}

rotate_key() {
  local old
  for old in $(aws_ iam list-access-keys --user-name "$AGENT_USER" --query 'AccessKeyMetadata[].AccessKeyId' --output text); do
    change iam delete-access-key --user-name "$AGENT_USER" --access-key-id "$old"
  done
  change iam create-access-key --user-name "$AGENT_USER" --query AccessKey --output json \
    | jq -r --arg region "$REGION" \
      '"AWS_ACCESS_KEY_ID=\(.AccessKeyId)\nAWS_SECRET_ACCESS_KEY=\(.SecretAccessKey)\nAWS_REGION=\($region)"' \
      >"$KEYS/aws.env"
  infisical_ secrets set --path "/$INFISICAL_FOLDER" --file "$KEYS/aws.env" >/dev/null
  note "stored a new $AGENT_USER key in Infisical $INFISICAL_ENV/$INFISICAL_FOLDER"
}

main() {
  local tool account
  for tool in aws jq infisical; do
    command -v "$tool" >/dev/null || fail "$tool is not installed"
  done
  account="$(account_id)" || fail "aws is not signed in"
  infisical_ secrets folders create --path / --name "$INFISICAL_FOLDER" >/dev/null 2>&1 || true
  infisical_ export --path "/$INFISICAL_FOLDER" >/dev/null \
    || fail "cannot reach Infisical $INFISICAL_ENV/$INFISICAL_FOLDER; run infisical login from the repository root"

  ensure_user
  ensure_customer_policy "$AGENT_POLICY" "$(agent_policy "$account")"
  ensure_user_policy "$AGENT_USER" "arn:aws:iam::${account}:policy/${AGENT_POLICY}"
  ensure_user_policy "$AGENT_USER" "$POWER_USER"
  [ "$DRY_RUN" = 1 ] || rotate_key
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
