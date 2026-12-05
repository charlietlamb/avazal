#!/usr/bin/env bash
set -euo pipefail

LEDGER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$LEDGER/deploy.sh"

DOMAIN="${LEDGER_DOMAIN:-ledger.avazal.com}"
ZONE="${DNS_ZONE:-avazal.com}"
REPO="${GITHUB_REPO:-charlietlamb/avazal}"
VERCEL_CLI="${VERCEL_CLI:-vercel@68.6.0}"
VERCEL_SCOPE="${VERCEL_SCOPE:-charlietlambs-projects}"
VERCEL_PROJECT="${VERCEL_PROJECT:-avazal}"
ORIGIN="https://$DOMAIN"

vercel_() {
  npx --yes "$VERCEL_CLI" "$@" --scope="$VERCEL_SCOPE"
}

preflight() {
  local tool
  for tool in aws docker psql jq bun openssl gh npx curl git; do
    command -v "$tool" >/dev/null || fail "$tool is not installed"
  done
  aws_ sts get-caller-identity >/dev/null || fail "aws is not signed in"
  docker info >/dev/null 2>&1 || fail "docker is not running"
  gh auth status >/dev/null 2>&1 || fail "gh is not signed in; run gh auth login"
  vercel_ whoami >/dev/null 2>&1 || fail "vercel is not signed in; run npx $VERCEL_CLI login"
  git -C "$ROOT" fetch --quiet origin main
  [ "$(git -C "$ROOT" rev-parse HEAD)" = "$(git -C "$ROOT" rev-parse FETCH_HEAD)" ] \
    || fail "check out an up-to-date main first (git checkout main && git pull)"
  [ -z "$(git -C "$ROOT" status --porcelain)" ] || fail "working tree is dirty"
}

wait_for_service() {
  local status
  for _ in $(seq 1 90); do
    status="$(aws_ apprunner describe-service --service-arn "$1" --query Service.Status --output text)"
    case "$status" in
      RUNNING) return 0 ;;
      CREATE_FAILED | DELETED | DELETE_FAILED) fail "service $APP is $status; check the App Runner console" ;;
    esac
    sleep 10
  done
  fail "service $APP still $status after 15 minutes"
}

deploy_with_origin() {
  local skip=0
  image_exists "$(revision)" && skip=1
  API_ORIGIN="$ORIGIN" SKIP_BUILD="$skip" bash "$LEDGER/deploy.sh"
}

custom_domains() {
  aws_ apprunner describe-custom-domains --service-arn "$1" --output json
}

ensure_custom_domain() {
  local arn="$1"
  if [ "$(custom_domains "$arn" | jq --arg d "$DOMAIN" '[.CustomDomains[] | select(.DomainName == $d)] | length')" = 0 ]; then
    log "linking $DOMAIN to $APP"
    aws_ apprunner associate-custom-domain --service-arn "$arn" --domain-name "$DOMAIN" \
      --no-enable-www-subdomain >/dev/null
  fi
}

dns_records() {
  local arn="$1" records
  for _ in $(seq 1 30); do
    records="$(custom_domains "$arn" | jq -c --arg d "$DOMAIN" '
      .DNSTarget as $target
      | (.CustomDomains[] | select(.DomainName == $d) | .CertificateValidationRecords // []) as $validation
      | select($validation | length > 0)
      | [($validation[] | {name: .Name, value: .Value}), {name: $d, value: $target}]')"
    if [ -n "$records" ]; then
      echo "$records"
      return
    fi
    sleep 10
  done
  fail "App Runner gave no certificate validation records for $DOMAIN"
}

ensure_cname() {
  local name="${1%.}" value="${2%.}"
  name="${name%".$ZONE"}"
  if vercel_ dns ls "$ZONE" 2>/dev/null | grep -E "[[:space:]]CNAME[[:space:]]" | grep -qF " $name "; then
    log "dns $name already exists"
    return
  fi
  log "dns $name CNAME $value"
  vercel_ dns add "$ZONE" "$name" CNAME "$value" >/dev/null
}

ensure_web_origin() {
  local dir
  dir="$(mktemp -d)"
  (
    cd "$dir"
    vercel_ link --yes --project="$VERCEL_PROJECT" >/dev/null
    vercel_ env rm LEDGER_API_ORIGIN production --yes >/dev/null 2>&1 || true
    printf %s "$ORIGIN" | vercel_ env add LEDGER_API_ORIGIN production >/dev/null
  )
  rm -rf "$dir"
  log "vercel LEDGER_API_ORIGIN=$ORIGIN"
}

ensure_github_variables() {
  gh variable set LEDGER_API_ORIGIN --repo "$REPO" --body "$ORIGIN"
  gh variable set LEDGER_DEPLOY_ENABLED --repo "$REPO" --body true
  log "github LEDGER_API_ORIGIN and LEDGER_DEPLOY_ENABLED set"
}

wait_for_domain() {
  for _ in $(seq 1 120); do
    if curl --fail --silent --max-time 15 "$ORIGIN/healthz/deep" | jq --exit-status '.ok == true' >/dev/null 2>&1; then
      return 0
    fi
    sleep 30
  done
  return 1
}

main() {
  local arn record
  preflight
  bash "$LEDGER/bootstrap.sh"
  arn="$(service_arn)"
  [ -n "$arn" ] && [ "$arn" != None ] || fail "bootstrap created no $APP service"
  wait_for_service "$arn"
  deploy_with_origin

  ensure_custom_domain "$arn"
  while read -r record; do
    ensure_cname "$(jq -r .name <<<"$record")" "$(jq -r .value <<<"$record")"
  done < <(dns_records "$arn" | jq -c '.[]')
  ensure_web_origin
  ensure_github_variables

  log "waiting for $ORIGIN/healthz/deep (certificate validation can take up to an hour)"
  wait_for_domain || fail "$DOMAIN is not healthy yet; rerun this script later, it skips what is done"
  gh workflow run deploy-web.yml --repo "$REPO" --ref main
  log "ledger live at $ORIGIN; web deploy started: gh run watch --repo $REPO \$(gh run list --repo $REPO --workflow deploy-web.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
}

main "$@"
