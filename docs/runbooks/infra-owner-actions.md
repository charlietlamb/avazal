# Infra owner actions

Owner-only infrastructure procedures. The scripts describe repository intent, not what is currently applied. Verify live settings before acting and apply changes only with explicit approval. Run approved AWS commands from the repository root on `main` with the appropriate profile (`us-east-2` unless noted).

## 1. Server resources (required, $0)

```sh
DRY_RUN=1 bash infra/server.sh
bash infra/server.sh
```

Reconciles queues, the data key, the attachments bucket, schedules and the instance role's policies. It defaults to `SKIP_COMPUTE=1` and `TASK_ROLE=AppRunnerAvazalInstanceRole`, so it never creates the Fargate stack. The script configures each EventBridge schedule with its own FIFO group so a slow sweep does not delay the others; verify the live targets separately. The script no longer writes any lifecycle rule to `avazal-attachments`. The owner's Nov 30, 2026 check returned `NoSuchLifecycleConfiguration`; recheck with `aws s3api get-bucket-lifecycle-configuration --bucket avazal-attachments` before relying on that result, because this bucket holds document bodies.

## 2. Alarms (+$3 to $5 a month)

```sh
DRY_RUN=1 bash infra/alarms.sh
bash infra/alarms.sh
```

Creates the `avazal-server-alarms` topic in `us-east-2` and `us-east-1`, the Route 53 uptime check on `https://api.avazal.com/healthz/deep`, the five alarms in [Alarms](deploy-server.md#alarms), and:

| Alarm | Fires when |
| --- | --- |
| `avazal-server-container-exit` | the App Runner service log says `Container exit code` (OOM kill 137 or a crash); a log metric filter counts it |
| `avazal-server-dlq-<queue>` | any message sits in `mail-sync-dlq.fifo`, `mail-ai-dlq`, `mail-ai-backfill-dlq` or `mail-outbox-dlq` |
| `avazal-server-mail-sync-backlog` | the oldest `mail-sync.fifo` message is over 30 minutes old for 15 minutes; failing jobs retry after 15 s, 1, 4 and 15 minutes (about 20 minutes) before dead-lettering, so normal backoff stays under it and the DLQ alarm catches real losses |

Check which alarms and subscriptions already exist before reconciling. Confirm any pending subscription emails AWS sends to `charlie@avazal.com`; a pending subscription does not receive alerts. Verify the uptime alarm in `us-east-1`, DLQ alarm state, and watcher delivery separately; the watcher also needs a working SNS publish path. The $2 is the health check and alarms; the checkers also keep App Runner's vCPU billed through the few idle gaps it had, up to about $2 more (see [Alarms](deploy-server.md#alarms)).

## 3. Dead-letter queues

```sh
bash infra/redrive-dlq.sh inspect mail-sync-dlq.fifo            # approximate counts and CloudWatch age
DRY_RUN=0 bash infra/redrive-dlq.sh redrive mail-sync-dlq.fifo  # back to mail-sync.fifo, 5 a second
bash infra/redrive-dlq.sh status mail-sync-dlq.fifo             # move task progress
DRY_RUN=0 bash infra/redrive-dlq.sh purge mail-sync-dlq.fifo    # or delete them for good
```

Inspection reads only queue metadata and the [SQS CloudWatch metric](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html) `ApproximateAgeOfOldestMessage` (requires `cloudwatch:GetMetricStatistics`). It reports an approximate maximum for the last 15 completed one-minute buckets, not a sample of individual messages. For a DLQ, the metric measures time since transfer, not original send time or remaining retention. Missing or unavailable data is unknown, not zero; sparse data covers only the reported buckets. Metrics may lag or be absent on inactive queues, and reading queue attributes can wake metric publication without receiving any messages.

`redrive` and `purge` only print what they would do without exactly `DRY_RUN=0`. `RATE` sets the redrive speed. Confirm the disposition with the owner before running either: redrive moves messages back to their source queues and purge deletes the entire DLQ, not just particular job types. Queue counts and age alone cannot establish which jobs are present or which ones recovered.

## 4. Secrets Manager to SSM Parameter Store (−$6 a month)

```sh
DRY_RUN=1 bash infra/secrets-to-ssm.sh migrate   # lists the 15 references it would repoint
bash infra/secrets-to-ssm.sh migrate
```

`migrate` adds the `read-parameters` policy to `AppRunnerAvazalInstanceRole` (`ssm:GetParameters` on `/avazal/server/core/*`, `kms:Decrypt` through SSM only), copies each secret the service references into a `SecureString` parameter of the same name under `/avazal/server/core/` (tagged `avazal:source` with the secret's ARN), points the service's runtime secrets at the parameters, and waits for the App Runner deployment and `/healthz/deep`. The image does not change. App Runner keeps the previous configuration if the new one fails to start. Values never leave AWS except through a 700-permission temp directory deleted on exit. Re-running it skips parameters that already match.

Rollback, at any point until step 5 has been past its 30 day window:

```sh
bash infra/secrets-to-ssm.sh rollback
```

It points every reference back at its Secrets Manager secret (restoring any scheduled for deletion) and redeploys the configuration. A value changed in SSM after the migration is not copied back; set it in Secrets Manager too before rolling back. Deploys keep reading `DATABASE_URL` from SSM while the parameter exists.

## 5. Retire the secrets (a week after step 4)

```sh
DRY_RUN=1 bash infra/secrets-to-ssm.sh retire
bash infra/secrets-to-ssm.sh retire
```

Refuses to run while the service still references Secrets Manager. Schedules each source secret for deletion with a 30 day recovery window. Secrets Manager does not bill secrets scheduled for deletion, so the $6 a month stops here. After the window, drop the now unused `read-avazal-secrets` policy from the instance role. Before running it, give any other reader of these secrets `ssm:GetParameter` on the parameters instead: the `avazal-ci` policy `deploy-avazal-server` (not in this repository) reads `avazal/server/core/DATABASE_URL` for the [`Deploy server` workflow](deploy-server.md#deploy).

From then on, add or change a server secret with `aws ssm put-parameter --type SecureString --overwrite --name /avazal/server/core/<NAME> --value <value>`. The next deploy attaches a new name; a changed value needs a deploy to reach running instances.

## 6. Leftovers (optional)

```sh
bash infra/cleanup-leftovers.sh                          # dry run of everything, prints evidence per item
DRY_RUN=0 bash infra/cleanup-leftovers.sh <item> ...    # applies only the items named
```

It never applies without `DRY_RUN=0` and at least one item name. Each item checks its own preconditions and keeps the resource when a check fails or cannot be read. "Recent activity" means any CloudTrail event naming it in the last `IDLE_DAYS` (default 90) days, looked up in `us-east-2` and `us-east-1`, where IAM and sign-in events land.

| Item | What it does | Kept when | Undo | Saves |
| --- | --- | --- | --- | --- |
| `anpord` | deletes the two `/aws/apprunner/anpord-server/…` log groups (about 11 MB, no retention) and the unused `anpord-server` auto scaling configuration | an `anpord-server` service still exists, or the configuration is attached to one | none; the logs are gone | ~$0 |
| `ecs-log-group` | deletes `/ecs/avazal-server` | it holds any bytes | recreate | $0 |
| `ecs-roles` | deletes `avazal-server-execution` and `avazal-server-task` with their policies | a role is the App Runner instance or ECR access role, is named in the `alias/avazal-data` key policy (run step 1 first), or has recent activity | recreate with `SKIP_COMPUTE=0` | $0, smaller attack surface |
| `kms` | schedules deletion (30 days) of customer managed keys other than `alias/avazal-data` | the key has grants, a cryptographic call in the last 90 days, a secret or bucket default encryption uses it, or any of those checks cannot be read | `aws kms cancel-key-deletion` within 30 days | $1 a month per key |
| `botcoin` | first run: deactivates the four `botcoin-*` users' access keys and removes console logins; a run a week later deletes the users. Deletes `botcoin-hisco-ec2-role` and empty `botcoin-*` buckets. Prints a non-empty bucket's size; `EXPIRE_BUCKETS=1` adds a one-day expiry rule so a later run can delete it | a user or the role has recent activity, an EC2 instance may use the role, or a bucket already has other lifecycle rules | reactivate keys until the second run; objects are gone once expired | S3 storage, four active access keys |
| `henry` | same two steps for the IAM user `henry` (console password last used Jun 21, one active key) | recent activity | reactivate the key or set a new password until the second run | an unused console login |
| `avazal-ci-key` | deactivates the `avazal-ci` access key used least recently, leaving one active | only one key is active, the least recently used one was used in the last 90 days, or its use cannot be read | `aws iam update-access-key --user-name avazal-ci --access-key-id <id> --status Active` | an unused active key |

`avazal-ci-key` only deactivates. Delete the key with `aws iam delete-access-key` after a week without breakage. A KMS key pending deletion that something still uses fails those calls with `KMSInvalidStateException`; cancel the deletion if one shows up in the logs.

## 7. Vercel build volume

November 2026 GitHub deployment statuses showed 877 production and 1,156 preview builds, with 13 sampled builds averaging about 49 seconds. That predates the version gate and is not invoice evidence or a basis for estimating current savings. After the gate, branches outside the old exclusion list (for example `todo-handoff-title`) still ran full preview builds, so Git deployments are now limited to `main`. Since 25 November 2026 every Pro build is billed per CPU minute, rounded up to a whole minute and multiplied by the machine's vCPUs, so the machine setting below matters more than build count.

In December 2026, with previews off, every push to `main` still started a Vercel build machine that the Ignored Build Step then cancelled: 77 cancelled against 11 real builds between 2 and 4 December. Cancelled builds count as deployments and are billed at least a whole minute times the machine's vCPUs, and the web build itself takes about 15 seconds, so the cancellations cost more than the deploys. Git deployments are now off entirely and `.github/workflows/deploy-web.yml` builds on the GitHub runner and uploads with `vercel deploy --prebuilt`, so Vercel Build CPU Minutes should fall to near zero. See [Web after the API](deploy-server.md#web-after-the-api). Add the `VERCEL_TOKEN` repository secret (Vercel → Account Settings → Tokens, scoped to `charlietlambs-projects`) or web deploys fail.

Dashboard settings to verify and consider, not confirmed current values:

| Setting | Where | Change | Saves a month |
| --- | --- | --- | --- |
| Build machine | `avazal` → Settings → Build and Deployment → Build Machine | Standard (or Elastic) instead of Turbo; builds take longer but cost about a seventh per minute | Re-estimate using post-gate usage |
| Concurrent builds | `avazal` → Settings → Build and Deployment → On-Demand Concurrent Builds | Run up to one build per branch: a newer push skips queued older ones | a few builds; pushes to main are rarely within a build's length |
| Spend Management | Team → Settings → Billing → Spend Management | Set a monthly budget (e.g. $40) with alerts at 50/75/100%; leave "pause production deployments" off so the site stays up | caps surprises |
| Usage check | Team → Usage | Confirm Build CPU Minutes is the main line and Fast Origin Transfer and Edge Requests stay inside the included 10 GB and 10M | — |

## 8. Agent AWS credentials

```sh
DRY_RUN=1 bash infra/agent-credentials.sh
bash infra/agent-credentials.sh
```

Run from the repository root with admin AWS credentials and `infisical login`. Creates the IAM user `hoplite-agent` with `PowerUserAccess` plus `hoplite-agent-iam`, which limits IAM writes to `avazal-*` and `AppRunnerAvazal*` roles, `deploy-avazal-*` policies and the `avazal-ci` user. That is what `infra/server.sh` and `infra/ledger-database.sh` need. Each run replaces the user's access keys and writes `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_REGION` to Infisical `prod` `/aws` (`INFISICAL_ENV` and `INFISICAL_FOLDER` override). Rerun it to rotate.

An agent reads them with `INFISICAL_E2E_ENV=prod INFISICAL_E2E_PATH=/aws bun scripts/cloud/secrets.ts` and runs `bash scripts/e2e/with-secrets.sh aws -- <command>`, using the [e2e identity](../development/cloud-e2e.md#secrets). Treat the key as near-admin: an `avazal-*` role it creates can carry any inline policy. Revoke it with `aws iam delete-access-key --user-name hoplite-agent --access-key-id <id>`.
