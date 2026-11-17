# Encryption keys runbook

How Avazal's encryption-at-rest keys are provisioned, monitored, rotated, destroyed and recovered. Design: `docs/plans/encryption.md`.

## What exists

| Thing | Where | Notes |
|---|---|---|
| Data master key | KMS `alias/avazal-data`, single-region `us-east-2` | Wraps every scope data key. Never leaves KMS. Annual KMS rotation is opt-in (`ROTATE_KMS=1`). |
| Attachments bucket | S3, SSE-S3 (`AES256`) default encryption | Objects are already sealed by the server with the organization key, so S3-side encryption is defence in depth only and SSE-S3 is free. |
| Scope data keys | Postgres `data_keys` | One row per scope and version. `wrapped_key` is the KMS ciphertext. `NULL` once destroyed. |
| SQS | every queue and DLQ | SSE-SQS (`SqsManagedSseEnabled`). Payloads carry ids only. |
| Server config | `DATA_KMS_KEY_ID` | Key ARN or alias. In Infisical (`avazal`, each env) and in the App Runner service environment (`infra/deploy-server.sh` sets it). |

Scopes are `chat:<workspaceId>`, `mail:<mailAccountId>` and `org:<organizationId>`. KMS sees the scope as encryption context, so CloudTrail logs which scope each `GenerateDataKey` and `Decrypt` was for.

## Provisioning

1. `infra/server.sh` creates the break-glass role `avazal-key-admin` if it is missing. Its trust policy lets the account assume it only with MFA. It is the only principal that can disable or schedule deletion of the key.
2. Preview: `DRY_RUN=1 bash infra/server.sh`. Then apply: `bash infra/server.sh`. For App Runner pass `TASK_ROLE=AppRunnerAvazalInstanceRole TASK_ROLE_SERVICE=tasks.apprunner.amazonaws.com SKIP_COMPUTE=1`. It creates the key and its alias, applies the key policy, turns on KMS rotation only with `ROTATE_KMS=1`, sets SSE-S3 on the bucket and SSE-SQS on every queue, grants the task role `kms:GenerateDataKey` and `kms:Decrypt` only, and prints `data key (DATA_KMS_KEY_ID): <arn>`.
3. Put that ARN in Infisical as `DATA_KMS_KEY_ID` for the environment, and redeploy. The script also writes it into a new task definition.
4. Run it again. The second run must print no `change:` lines.

Key policy summary:

- The account root administers the key but cannot disable it or schedule its deletion.
- Only `avazal-key-admin` may `DisableKey`, `ScheduleKeyDeletion` or `CancelKeyDeletion`.
- The server task role may `GenerateDataKey` and `Decrypt` the data key only with exactly one encryption context key, `scope`, whose value starts with `chat:`, `mail:` or `org:`. It cannot call `Encrypt`, `ReEncrypt` or any admin action.

## Monitoring

Create these CloudTrail alarms (EventBridge rule on `aws.kms`, notify on-call):

- `ScheduleKeyDeletion`, `DisableKey`, `PutKeyPolicy`, `DeleteAlias`, `UpdateAlias` on the key: page immediately.
- `Decrypt` failures (`errorCode` present) above a few per minute: page. It means a wrong key, a policy change or tampered `data_keys` rows.
- A spike of `GenerateDataKey`: warn. Scope keys are cached for 15 minutes, so steady traffic is low.

Server logs carry `scope` and key ids only, never key material or content.

## Rotation

- KMS key rotation is off by default. The scope data keys below already rotate at the application level, and every scope key can be re-wrapped. Set `ROTATE_KMS=1` to turn on yearly KMS rotation: old key material stays in KMS, so old wrapped keys still decrypt. It costs $1 a month per rotation for the first two rotations (see Cost).
- A scope data key rotates automatically once 2^30 values have been sealed with it (shared counter `data_keys.seals_reserved`). To rotate one on demand, run `bun run --cwd apps/server keys:rotate <scope>` (for example `mail:macc_…`) with the server's database, KMS and queue settings. It retires the current key, mints a new one and enqueues a `RotateScopeKey` job (`scope` and the old key id only) on the mail queue, in the FIFO group `keys:<scope>`.
- The job re-seals every sealed table of the scope: up to 200 rows per transaction, 50 batches per run, then it defers itself for a second. Rows are locked with `SKIP LOCKED`, so syncs and sends never wait for it. Each row is opened and sealed again with the new key, and its search terms and lookups are re-hashed in the same statement. Search works throughout because queries match every live key of the scope.
- When no row is left on the old key, the job waits until 30 minutes (two cache lifetimes) after the rotation, re-seals anything other servers wrote with their cached copy of the old key, and then destroys it. It is resumable and idempotent: a rerun only finds rows still sealed with the old key, and a job for a key that is current or already destroyed finishes at once.
- Organization keys are rotated but the old one is kept. Attachment objects in S3 are sealed with the organization key and the job does not re-seal objects.
- The `SweepKeys` job enqueues a rotation job for every key retired more than an hour ago and not destroyed, so automatic rotations and lost jobs finish on their own. Local schedules run it hourly. In production `infra/server.sh` creates the hourly EventBridge schedule `avazal-server-sweep-keys`, which sends `{"_tag":"SweepKeys"}` to the mail queue.
- A chat ingest payload still queued when the old chat key is destroyed is dropped with a log line, like an oversized one; the event is expected to come back through reconcile or backfill.

## Destroying a scope (crypto-shredding)

Disconnecting a chat workspace, removing a mailbox or deleting an organization destroys the matching scope keys at once (`wrapped_key` set to `NULL`, `destroyed_at` set). Rows, search terms and attachments for that scope become unreadable at once. Chat rows are deleted with the workspace. Mail rows of a removed mailbox stay sealed and unreadable; nothing deletes them yet, so add a clean-up job before relying on row deletion for storage.

Limits to know:

- Another server process may hold the opened key in memory for up to 15 minutes (2 more before it is wiped). Restart the fleet if a destroy must be effective everywhere immediately.
- A database backup taken before the destroy still contains the wrapped key. Restoring that backup with the KMS key available makes the scope readable again. Keep automated backup retention at 14 days or less, so destroyed scopes become unrecoverable once the clean-up window has passed, and never restore a backup into production to recover one tenant without legal sign-off.

## Key loss and recovery

| Situation | What to do |
|---|---|
| KMS key scheduled for deletion | Within the pending window (30 days), `avazal-key-admin` runs `aws kms cancel-key-deletion --key-id <arn>` then `aws kms enable-key --key-id <arn>`. Find who scheduled it in CloudTrail. |
| KMS key disabled | `avazal-key-admin` runs `aws kms enable-key`. Servers recover on their own: `KeyUnavailable` is retried and cached scopes keep working for up to 15 minutes. |
| `us-east-2` KMS outage | Scope keys already cached keep working for up to 15 minutes; new scopes and cache refills fail with `KeyUnavailable` and are retried. The key is single-region to keep cost at about $1 a month, so wait for the region to recover. If a cross-region failover is ever required, re-create the key as a multi-region key and re-wrap `data_keys` before relying on it. |
| Key policy broken (server gets `AccessDenied`) | Reapply with `bash infra/server.sh`. The root account can always `PutKeyPolicy`. |
| KMS key actually deleted | All data is lost. Wrapped keys are useless without it. This is why deletion is restricted to the break-glass role and alarmed. |
| `data_keys` rows lost or corrupted | Restore `data_keys` from the latest backup. Rows sealed with keys created after that backup cannot be opened and must be resynced from the provider (Slack, Gmail, Google Calendar). |

## Restore drill (quarterly)

Follow [Backups and restore drills](backups.md#full-restore-drill-quarterly) for retention verification, isolation, database validation, timing and cleanup. This section records only the key-decryption part of that full procedure.

1. Restore Postgres to an isolated Neon branch at a recorded point in time. Never restore over production.
2. Point a one-off server task at it with the production `DATA_KMS_KEY_ID` and a read-only database user.
3. Run `bun run --cwd apps/server keys:restore-drill`. For every scope in `data_keys` it unwraps each live data key through KMS and opens up to 20 rows of every sealed table of that scope, cell by cell. It prints a table of opened, destroyed and failed values per table, then the number of scopes, destroyed scopes, keys unwrapped, values opened and failures, and the time taken. Values of destroyed scopes count as destroyed, not failed. Any failure (a value that does not open, or a scope whose keys KMS refuses) is listed and the script exits non-zero.
4. Record the date, branch id/restore point, counts and time taken in the drill log below; link this result from the full drill log in `backups.md`, then follow that procedure through cleanup.

Drill log:

| Date | Branch / restore point | Keys unwrapped | Values opened | Failures | Time |
|---|---|---|---|---|---|

## Cost

Expected about $1 a month:

- One customer-managed KMS key: $1 a month.
- `GenerateDataKey` and `Decrypt` requests: one per scope key per server process every 15 minutes at most, well inside the 20,000 free requests a month at launch scale ($0.03 per 10,000 after that).
- SSE-S3 on the bucket, SSE-SQS on the queues and the hourly `SweepKeys` schedule: free (EventBridge Scheduler free tier).
- Optional `ROTATE_KMS=1`: each yearly rotation adds $1 a month for the first two rotations, then nothing more.
- Not used, to keep cost down: a multi-region replica (another $1 a month per replica) and a separate SSE-KMS storage key (another $1 a month plus S3 request charges).
