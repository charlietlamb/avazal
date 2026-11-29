#!/usr/bin/env bash
set -euo pipefail

DRY_RUN="${DRY_RUN:-1}"
source "$(dirname "${BASH_SOURCE[0]}")/server.sh"

ITEMS=(anpord ecs-log-group ecs-roles kms botcoin henry avazal-ci-key)
IDLE_DAYS="${IDLE_DAYS:-90}"
BOTCOIN_USERS=(botcoin-backtest botcoin-backtester-ro botcoin-hisco-s3-writer botcoin-server-config)
BOTCOIN_ROLE=botcoin-hisco-ec2-role
BOTCOIN_BUCKETS=(botcoin-hisco-history botcoin-config)
CRYPTO_EVENTS='["Decrypt", "Encrypt", "GenerateDataKey", "GenerateDataKeyWithoutPlaintext", "ReEncrypt", "Sign", "Verify", "GenerateMac", "VerifyMac"]'

say() {
  echo "cleanup: $*" >&2
}

lines() {
  tr '\t' '\n' | grep -v '^None$' | grep -v '^$' || true
}

cloudtrail_events() {
  aws_ cloudtrail lookup-events --start-time "$(date -u -d "-${IDLE_DAYS} days" +%FT%TZ 2>/dev/null || date -u -v-"${IDLE_DAYS}"d +%FT%TZ)" \
    --lookup-attributes "AttributeKey=$1,AttributeValue=$2" --max-items 200 --output json \
    | jq -r '.Events[]? | [.EventTime, .EventName] | @tsv'
}

activity() {
  local events
  events="$(cloudtrail_events "$1" "$2")"
  if [ -z "$events" ]; then
    echo "no CloudTrail events in ${IDLE_DAYS} days"
  else
    echo "$(wc -l <<<"$events" | tr -d ' ') recent CloudTrail events, newest $(sort -r <<<"$events" | head -1 | tr '\t' ' ')"
  fi
}

retire_role() {
  local role="$1" item
  for item in $(aws_ iam list-role-policies --role-name "$role" --query PolicyNames --output text | lines); do
    change iam delete-role-policy --role-name "$role" --policy-name "$item" >/dev/null
  done
  for item in $(aws_ iam list-attached-role-policies --role-name "$role" --query 'AttachedPolicies[].PolicyArn' --output text | lines); do
    change iam detach-role-policy --role-name "$role" --policy-arn "$item" >/dev/null
  done
  for item in $(aws_ iam list-instance-profiles-for-role --role-name "$role" --query 'InstanceProfiles[].InstanceProfileName' --output text | lines); do
    change iam remove-role-from-instance-profile --instance-profile-name "$item" --role-name "$role" >/dev/null
    change iam delete-instance-profile --instance-profile-name "$item" >/dev/null
  done
  change iam delete-role --role-name "$role" >/dev/null
}

retire_user() {
  local user="$1" item
  if aws_ iam get-login-profile --user-name "$user" >/dev/null 2>&1; then
    change iam delete-login-profile --user-name "$user" >/dev/null
  fi
  for item in $(aws_ iam list-access-keys --user-name "$user" --query 'AccessKeyMetadata[].AccessKeyId' --output text | lines); do
    change iam delete-access-key --user-name "$user" --access-key-id "$item" >/dev/null
  done
  for item in $(aws_ iam list-user-policies --user-name "$user" --query PolicyNames --output text | lines); do
    change iam delete-user-policy --user-name "$user" --policy-name "$item" >/dev/null
  done
  for item in $(aws_ iam list-attached-user-policies --user-name "$user" --query 'AttachedPolicies[].PolicyArn' --output text | lines); do
    change iam detach-user-policy --user-name "$user" --policy-arn "$item" >/dev/null
  done
  for item in $(aws_ iam list-groups-for-user --user-name "$user" --query 'Groups[].GroupName' --output text | lines); do
    change iam remove-user-from-group --user-name "$user" --group-name "$item" >/dev/null
  done
  for item in $(aws_ iam list-mfa-devices --user-name "$user" --query 'MFADevices[].SerialNumber' --output text | lines); do
    change iam deactivate-mfa-device --user-name "$user" --serial-number "$item" >/dev/null
    change iam delete-virtual-mfa-device --serial-number "$item" >/dev/null
  done
  for item in $(aws_ iam list-signing-certificates --user-name "$user" --query 'Certificates[].CertificateId' --output text | lines); do
    change iam delete-signing-certificate --user-name "$user" --certificate-id "$item" >/dev/null
  done
  for item in $(aws_ iam list-ssh-public-keys --user-name "$user" --query 'SSHPublicKeys[].SSHPublicKeyId' --output text | lines); do
    change iam delete-ssh-public-key --user-name "$user" --ssh-public-key-id "$item" >/dev/null
  done
  for item in $(aws_ iam list-service-specific-credentials --user-name "$user" --query 'ServiceSpecificCredentials[].ServiceSpecificCredentialId' --output text | lines); do
    change iam delete-service-specific-credential --user-name "$user" --service-specific-credential-id "$item" >/dev/null
  done
  change iam delete-user --user-name "$user" >/dev/null
}

user_exists() {
  aws_ iam get-user --user-name "$1" >/dev/null 2>&1 || aws_ iam list-access-keys --user-name "$1" >/dev/null 2>&1
}

clean_anpord() {
  local group config
  for group in $(aws_ logs describe-log-groups --log-group-name-prefix /aws/apprunner/anpord-server/ \
    --query 'logGroups[].logGroupName' --output text | lines); do
    say "log group $group: $(aws_ logs describe-log-groups --log-group-name-prefix "$group" \
      --query 'logGroups[0].[storedBytes, retentionInDays]' --output text | tr '\t' ' ') (bytes, retention)"
    change logs delete-log-group --log-group-name "$group" >/dev/null
  done
  config="$(aws_ apprunner list-auto-scaling-configurations --auto-scaling-configuration-name anpord-server \
    --query 'AutoScalingConfigurationSummaryList[0].[AutoScalingConfigurationArn, HasAssociatedService]' --output text)"
  if [ "$config" = None ] || [ -z "$config" ]; then
    note "no anpord-server auto scaling configuration"
  elif [ "${config##*$'\t'}" != False ]; then
    say "anpord-server auto scaling configuration is still used by a service; keeping it"
  else
    change apprunner delete-auto-scaling-configuration --auto-scaling-configuration-arn "${config%%$'\t'*}" \
      --delete-all-revisions >/dev/null
  fi
}

clean_ecs_log_group() {
  local bytes
  bytes="$(aws_ logs describe-log-groups --log-group-name-prefix "/ecs/${APP}" \
    --query "logGroups[?logGroupName=='/ecs/${APP}'].storedBytes | [0]" --output text)"
  case "$bytes" in
    None | "") note "no /ecs/${APP} log group" ;;
    0) change logs delete-log-group --log-group-name "/ecs/${APP}" >/dev/null ;;
    *) say "/ecs/${APP} holds $bytes bytes; keeping it" ;;
  esac
}

clean_ecs_roles() {
  local role arn key_policy instance_role
  instance_role="$(aws_ apprunner describe-service --service-arn "$(aws_ apprunner list-services \
    --query "ServiceSummaryList[?ServiceName=='$APP'].ServiceArn | [0]" --output text)" \
    --query Service.InstanceConfiguration.InstanceRoleArn --output text)"
  key_policy="$(aws_ kms get-key-policy --key-id "$DATA_KEY_ALIAS" --policy-name default --query Policy --output text 2>/dev/null || echo unreadable)"
  for role in "${APP}-execution" "${APP}-task"; do
    arn="$(aws_ iam list-roles --query "Roles[?RoleName=='$role'].Arn | [0]" --output text)"
    if [ "$arn" = None ]; then
      note "role $role already gone"
    elif [ "$arn" = "$instance_role" ]; then
      say "role $role is the App Runner instance role; keeping it"
    elif [ "$key_policy" = unreadable ] && [ "$DRY_RUN" != 1 ]; then
      say "cannot read the $DATA_KEY_ALIAS key policy; keeping $role"
    elif [[ "$key_policy" == *"$arn"* ]]; then
      say "role $role is named in the $DATA_KEY_ALIAS key policy; rerun infra/server.sh first, then this"
    else
      say "role $role: last used $(aws_ iam get-role --role-name "$role" --query 'Role.RoleLastUsed.LastUsedDate' \
        --output text 2>/dev/null || echo unknown), $(activity ResourceName "$arn")"
      retire_role "$role"
    fi
  done
}

key_referenced() {
  local arn="$1" bucket
  aws_ secretsmanager list-secrets --query "SecretList[?KmsKeyId=='$arn' || KmsKeyId=='${arn##*/}'].Name" \
    --output text 2>/dev/null | lines
  for bucket in $(aws_ s3api list-buckets --query 'Buckets[].Name' --output text | lines); do
    if aws_ s3api get-bucket-encryption --bucket "$bucket" --output text 2>/dev/null | grep -q "${arn##*/}"; then
      echo "s3://$bucket"
    fi
  done
}

clean_kms() {
  local data_key key arn meta grants used references
  data_key="$(aws_ kms describe-key --key-id "$DATA_KEY_ALIAS" --query KeyMetadata.KeyId --output text 2>/dev/null || echo unknown)"
  for key in $(aws_ kms list-keys --query 'Keys[].KeyId' --output text | lines); do
    arn="arn:aws:kms:${REGION}:$(account_id):key/$key"
    meta="$(aws_ kms describe-key --key-id "$key" --query 'KeyMetadata.[KeyManager, KeyState, CreationDate, Description]' \
      --output text 2>/dev/null || echo unreadable)"
    if [ "$key" = "$data_key" ]; then
      note "key $key is $DATA_KEY_ALIAS"
      continue
    fi
    if [ "$meta" = unreadable ] || [ "$data_key" = unknown ]; then
      say "key $key: cannot describe it; $(activity ResourceName "$arn")"
      [ "$DRY_RUN" = 1 ] || continue
    elif [[ "$meta" != CUSTOMER* ]] || [[ "$meta" == *PendingDeletion* ]]; then
      continue
    fi
    used="$(cloudtrail_events ResourceName "$arn" | jq -R --argjson names "$CRYPTO_EVENTS" \
      'split("\t")[1] as $name | select($names | index($name))' | wc -l | tr -d ' ')"
    grants="$(aws_ kms list-grants --key-id "$key" --query 'length(Grants)' --output text 2>/dev/null || echo unknown)"
    references="$(key_referenced "$arn" | tr '\n' ' ')"
    say "key $key: ${meta//$'\t'/ }; aliases $(aws_ kms list-aliases --key-id "$key" --query 'Aliases[].AliasName' \
      --output text 2>/dev/null || echo unknown); grants $grants; crypto calls in ${IDLE_DAYS} days $used; used by ${references:-nothing found}"
    if [ "$used" != 0 ] || [ -n "$references" ] || { [ "$grants" != 0 ] && [ "$grants" != unknown ]; }; then
      say "keeping key $key"
      continue
    fi
    change kms schedule-key-deletion --key-id "$key" --pending-window-in-days 30 >/dev/null
  done
}

clean_botcoin() {
  local user bucket name objects
  for user in "${BOTCOIN_USERS[@]}"; do
    if user_exists "$user"; then
      say "user $user: $(activity Username "$user")"
      retire_user "$user"
    else
      note "user $user already gone"
    fi
  done
  if aws_ iam list-role-policies --role-name "$BOTCOIN_ROLE" >/dev/null 2>&1; then
    say "role $BOTCOIN_ROLE: $(activity ResourceName "arn:aws:iam::$(account_id):role/$BOTCOIN_ROLE")"
    retire_role "$BOTCOIN_ROLE"
  fi
  for name in "${BOTCOIN_BUCKETS[@]}"; do
    bucket="${name}-$(account_id)-${REGION}"
    aws_ s3api head-bucket --bucket "$bucket" >/dev/null 2>&1 || { note "bucket $bucket already gone"; continue; }
    objects="$(aws_ s3api list-object-versions --bucket "$bucket" --max-items 1 \
      --query 'length([Versions, DeleteMarkers][])' --output text 2>/dev/null \
      || aws_ s3api list-objects-v2 --bucket "$bucket" --max-items 1 --query 'KeyCount' --output text)"
    if [ "$objects" = 0 ]; then
      change s3api delete-bucket --bucket "$bucket" >/dev/null
    else
      say "bucket $bucket is not empty; expiring every object and version with a lifecycle rule, rerun after a day or two to delete it"
      change s3api put-bucket-lifecycle-configuration --bucket "$bucket" --lifecycle-configuration '{"Rules": [{
        "ID": "empty-bucket", "Status": "Enabled", "Filter": {},
        "Expiration": {"Days": 1}, "NoncurrentVersionExpiration": {"NoncurrentDays": 1},
        "AbortIncompleteMultipartUpload": {"DaysAfterInitiation": 1}}]}' >/dev/null
    fi
  done
}

clean_henry() {
  if ! user_exists henry; then
    note "user henry already gone"
    return
  fi
  say "user henry: console password last used $(aws_ iam list-users --query "Users[?UserName=='henry'].PasswordLastUsed | [0]" \
    --output text), groups $(aws_ iam list-groups-for-user --user-name henry --query 'Groups[].GroupName' --output text), \
MFA devices $(aws_ iam list-mfa-devices --user-name henry --query 'length(MFADevices)' --output text), $(activity Username henry)"
  retire_user henry
}

clean_avazal_ci_key() {
  local keys used stale line
  keys="$(aws_ iam list-access-keys --user-name avazal-ci --query "AccessKeyMetadata[?Status=='Active'].AccessKeyId" \
    --output text | lines)"
  if [ "$(wc -l <<<"$keys" | tr -d ' ')" -lt 2 ]; then
    note "avazal-ci has one active key"
    return
  fi
  used="$(for key in $keys; do
    printf '%s %s\n' "$(aws_ iam get-access-key-last-used --access-key-id "$key" --query 'AccessKeyLastUsed.LastUsedDate' \
      --output text 2>/dev/null || cloudtrail_events AccessKeyId "$key" | sort -r | head -1 | cut -f1)" "$key"
  done | sed -e 's/^None /0000-never /' -e 's/^ /0000-never /' | sort)"
  while read -r line; do say "avazal-ci key last used $line"; done <<<"$used"
  stale="$(head -1 <<<"$used" | cut -d' ' -f2)"
  say "deactivating the avazal-ci key used least recently (reactivate with update-access-key --status Active)"
  change iam update-access-key --user-name avazal-ci --access-key-id "$stale" --status Inactive >/dev/null
}

cleanup_main() {
  local item
  if [ "$#" = 0 ]; then
    [ "$DRY_RUN" = 1 ] || { say "name the items to apply: ${ITEMS[*]}"; exit 1; }
    set -- "${ITEMS[@]}"
  fi
  for item in "$@"; do
    [[ " ${ITEMS[*]} " == *" $item "* ]] || { say "unknown item $item; items: ${ITEMS[*]}"; exit 1; }
    say "== $item$([ "$DRY_RUN" = 1 ] && echo ' (dry run)')"
    "clean_${item//-/_}"
  done
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  cleanup_main "$@"
fi
