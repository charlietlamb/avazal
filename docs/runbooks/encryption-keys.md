# Encryption keys runbook

How Avazal's encryption-at-rest keys are provisioned, monitored, rotated, destroyed and recovered. Design: `docs/plans/encryption.md`.

## What exists

| Thing | Where | Notes |
|---|---|---|
| Data master key | KMS `alias/avazal-data`, multi-region, primary in `us-east-2`, replica in `us-west-2` | Wraps every scope data key. Never leaves KMS. Annual KMS rotation on. |
| Storage key | KMS `alias/avazal-storage`, multi-region | S3 SSE-KMS default for the attachments bucket, with a bucket key. Usable only through S3. |
| Scope data keys | Postgres `data_keys` | One row per scope and version. `wrapped_key` is the KMS ciphertext. `NULL` once destroyed. |
| SQS | every queue and DLQ | SSE-SQS (`SqsManagedSseEnabled`). Payloads carry ids only. |
| Server config | `DATA_KMS_KEY_ID` | Key ARN or alias. In Infisical (`avazal`, each env) and in the ECS task definition environment. |

Scopes are `chat:<workspaceId>`, `mail:<mailAccountId>` and `org:<organizationId>`. KMS sees the scope as encryption context, so CloudTrail logs which scope each `GenerateDataKey` and `Decrypt` was for.

## Provisioning

1. Create the break-glass role `avazal-key-admin` by hand (MFA required in its trust policy). It is the only principal that can disable or schedule deletion of either key.
2. Preview: `DRY_RUN=1 bash infra/server.sh`. Then apply: `bash infra/server.sh`. It creates both keys, their aliases, the `us-west-2` replicas, turns on rotation, applies the key policies, sets SSE-KMS on the bucket and SSE on every queue, grants the task role `kms:GenerateDataKey` and `kms:Decrypt` only, and prints `data key (DATA_KMS_KEY_ID): <arn>`.
3. Put that ARN in Infisical as `DATA_KMS_KEY_ID` for the environment, and redeploy. The script also writes it into a new task definition.
4. Run it again. The second run must print no `change:` lines.

Key policy summary:

- The account root administers the key but cannot disable it or schedule its deletion.
- Only `avazal-key-admin` may `DisableKey`, `ScheduleKeyDeletion` or `CancelKeyDeletion`.
- The server task role may `GenerateDataKey` and `Decrypt` the data key only with exactly one encryption context key, `scope`, whose value starts with `chat:`, `mail:` or `org:`. It cannot call `Encrypt`, `ReEncrypt` or any admin action.
- The storage key may be used by the task role only through S3 in this account.

## Monitoring

Create these CloudTrail alarms (EventBridge rule on `aws.kms`, notify on-call):

- `ScheduleKeyDeletion`, `DisableKey`, `PutKeyPolicy`, `DeleteAlias`, `UpdateAlias` on either key: page immediately.
- `Decrypt` failures (`errorCode` present) above a few per minute: page. It means a wrong key, a policy change or tampered `data_keys` rows.
- A spike of `GenerateDataKey`: warn. Scope keys are cached for 15 minutes, so steady traffic is low.

Server logs carry `scope` and key ids only, never key material or content.

## Rotation

- The KMS key rotates itself yearly. Nothing to do: old key material stays in KMS, so old wrapped keys still decrypt.
- A scope data key rotates automatically once 2^30 values have been sealed with it (shared counter `data_keys.seals_reserved`), or on demand with the rotation job. The job re-seals every row and re-hashes search terms in batches, then destroys the old key once no row references it and two cache lifetimes have passed. It is resumable: rerunning it picks up only rows still sealed with the old key. Search works throughout because queries match every live key of the scope.

## Destroying a scope (crypto-shredding)

Disconnecting a chat workspace, removing a mailbox or deleting an organization destroys the matching scope keys at once (`wrapped_key` set to `NULL`, `destroyed_at` set). Rows, search terms and attachments for that scope become unreadable. The existing 14-day deletion then removes the rows.

Limits to know:

- Another server process may hold the opened key in memory for up to 15 minutes (2 more before it is wiped). Restart the fleet if a destroy must be effective everywhere immediately.
- A database backup taken before the destroy still contains the wrapped key. Restoring that backup with the KMS key available makes the scope readable again. Keep automated backup retention at 14 days or less, so destroyed scopes become unrecoverable once the clean-up window has passed, and never restore a backup into production to recover one tenant without legal sign-off.

## Key loss and recovery

| Situation | What to do |
|---|---|
| KMS key scheduled for deletion | Within the pending window (30 days), `avazal-key-admin` runs `aws kms cancel-key-deletion --key-id <arn>` then `aws kms enable-key --key-id <arn>`. Find who scheduled it in CloudTrail. |
| KMS key disabled | `avazal-key-admin` runs `aws kms enable-key`. Servers recover on their own: `KeyUnavailable` is retried and cached scopes keep working for up to 15 minutes. |
| `us-east-2` KMS outage | Set `DATA_KMS_KEY_ID` to the `us-west-2` replica ARN and `AWS_REGION=us-west-2` for the server, then redeploy. The server rewrites stored multi-region ARNs to its own region, so existing wrapped keys decrypt through the replica. |
| Key policy broken (server gets `AccessDenied`) | Reapply with `bash infra/server.sh`. The root account can always `PutKeyPolicy`. |
| KMS key actually deleted | All data is lost. Wrapped keys are useless without it. This is why deletion is restricted to the break-glass role and alarmed. |
| `data_keys` rows lost or corrupted | Restore `data_keys` from the latest backup. Rows sealed with keys created after that backup cannot be opened and must be resynced from the provider (Slack, Gmail, Google Calendar). |

## Restore drill (quarterly)

1. Restore the latest database snapshot into a scratch instance. Never into production.
2. Point a one-off server task at it with the production `DATA_KMS_KEY_ID` and a read-only database user.
3. Run `bun apps/server/scripts/keys/restore-drill.ts`. It unwraps every live data key through KMS and opens a sample of sealed values from every sealed table for each scope, then prints counts of opened, destroyed and failed values. Any failure other than destroyed scopes fails the drill.
4. Record the date, snapshot id, counts and time taken in the drill log below, then delete the scratch instance.

Drill log:

| Date | Snapshot | Keys unwrapped | Values opened | Failures | Time |
|---|---|---|---|---|---|
