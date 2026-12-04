# Infra owner actions

Owner-only infrastructure procedures. The scripts describe repository intent, not what is currently applied. Verify live settings before acting and apply changes only with explicit approval. Run approved AWS commands from the repository root on `main` with the appropriate profile (`us-east-2` unless noted).

## 1. Server resources (required, $0)

```sh
DRY_RUN=1 bash infra/server.sh
bash infra/server.sh
```

Reconciles queues, the data key, the attachments bucket, schedules and the instance role's policies. The defaults `SKIP_COMPUTE=1` and `TASK_ROLE=AppRunnerAvazalInstanceRole` skip the Fargate stack. The script gives each EventBridge schedule its own FIFO group so a slow sweep does not block other schedules by FIFO ordering; verify the live targets separately. The script neither adds nor removes lifecycle rules on `avazal-attachments`. The owner's Nov 30, 2026 check returned `NoSuchLifecycleConfiguration`; recheck with `aws s3api get-bucket-lifecycle-configuration --bucket avazal-attachments` before relying on that result, because this bucket holds document bodies.

## 2. Alarms (+$3 to $5 a month)

```sh
DRY_RUN=1 bash infra/alarms.sh
bash infra/alarms.sh
```

Creates the `avazal-server-alarms` topic in `us-east-2` and `us-east-1`, the Route 53 uptime check on `https://api.avazal.com/healthz/deep`, the five alarms in [Alarms](deploy-server.md#alarms), and:

| Alarm | Fires when |
| --- | --- |
| `avazal-server-container-exit` | the App Runner service log says `Container exit code` (OOM kill 137 or a crash); a log metric filter counts it |
| `avazal-server-dlq-<queue>` | at least one message is visible in `mail-sync-dlq.fifo`, `mail-ai-dlq`, `mail-ai-backfill-dlq` or `mail-outbox-dlq` |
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
DRY_RUN=1 bash infra/secrets-to-ssm.sh migrate   # reads current values and previews reference changes
bash infra/secrets-to-ssm.sh migrate
```

`migrate` adds the `read-parameters` policy to the service's instance role (`ssm:GetParameters` on `/avazal/server/core/*`, `kms:Decrypt` through SSM only), copies its Secrets Manager references to same-named `SecureString` parameters under `/avazal/server/core/` (tagged `avazal:source` with the source ARN), and repoints the runtime secrets. If the references change, it waits for the App Runner deployment and `/healthz/deep`. The image does not change. If the script fails, verify the active configuration: App Runner may roll back a failed rollout, but a failed deep health check after a successful update does not trigger a rollback in this script. Even a dry run attempts to read secret values into an owner-only temp directory deleted on exit. Re-running it does not rewrite matching parameter values.

Before rolling back, confirm that each current SSM reference has an `avazal:source` tag pointing to a Secrets Manager secret that still exists or is recoverable:

```sh
bash infra/secrets-to-ssm.sh rollback
```

Rollback restores Secrets Manager secrets scheduled for deletion and repoints the service to them. The script stops on an SSM-only reference without a source tag, so plan those references separately before running it. A value changed in SSM after migration is not copied back; reconcile the source value before repointing traffic. The image deploy script still prefers SSM for the migration `DATABASE_URL` even after the service points to Secrets Manager.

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

November 2026 GitHub deployment statuses showed 877 production and 1,156 preview builds, with 13 sampled builds averaging about 49 seconds. That predates the version gate and is not invoice evidence or a basis for estimating current savings.

See [Web after the API](deploy-server.md#web-after-the-api) for the version gate and branch exclusions configured in the repo. To rebuild an existing deployment without a bump, an authorized operator can use **Redeploy** on the intended deployment in Vercel and untick **Use project's Ignore Build Step**. That rebuilds the selected revision; it is not a way to deploy a different commit.

Dashboard settings to verify and consider, not confirmed current values:

| Setting | Where | Change | Saves a month |
| --- | --- | --- | --- |
| Build machine | `avazal` → Settings → Build and Deployment → Build Machine | Standard (or Elastic) instead of Turbo; builds take longer but cost about a seventh per minute | Re-estimate using post-gate usage |
| Concurrent builds | `avazal` → Settings → Build and Deployment → On-Demand Concurrent Builds | Run up to one build per branch: a newer push skips queued older ones | a few builds; pushes to main are rarely within a build's length |
| Spend Management | Team → Settings → Billing → Spend Management | Set a monthly budget (e.g. $40) with alerts at 50/75/100%; leave "pause production deployments" off so the site stays up | caps surprises |
| Usage check | Team → Usage | Confirm Build CPU Minutes is the main line and Fast Origin Transfer and Edge Requests stay inside the included 10 GB and 10M | — |
