# Infra owner actions

One-time AWS changes that agents prepare but do not apply. Run them from the repository root on `main` with the admin AWS profile (`us-east-2`). Every script previews with `DRY_RUN=1` and is safe to re-run.

## 1. Alarms (+$2 a month)

```sh
DRY_RUN=1 bash infra/alarms.sh   # preview
bash infra/alarms.sh
```

Creates the `avazal-server-alarms` topic in `us-east-2` and `us-east-1`, the Route 53 uptime check on `https://api.avazal.com/healthz/deep`, and the five alarms in [Alarms](deploy-server.md#alarms). Confirm the two subscription emails AWS sends to `charlie@avazal.com`; until then nothing is delivered. Check it with `aws --region us-east-1 cloudwatch describe-alarms --alarm-names avazal-server-uptime --query 'MetricAlarms[0].StateValue'`, which should read `OK` within five minutes.

## 2. Secrets Manager to SSM Parameter Store (−$6 a month)

```sh
DRY_RUN=1 bash infra/secrets-to-ssm.sh migrate   # lists the 15 references it would repoint
bash infra/secrets-to-ssm.sh migrate
```

`migrate` adds the `read-parameters` policy to `AppRunnerAvazalInstanceRole` (`ssm:GetParameters` on `/avazal/server/core/*`, `kms:Decrypt` through SSM only), copies each secret the service references into a `SecureString` parameter of the same name under `/avazal/server/core/` (tagged `avazal:source` with the secret's ARN), points the service's runtime secrets at the parameters, and waits for the App Runner deployment and `/healthz/deep`. The image does not change. App Runner keeps the previous configuration if the new one fails to start. Values never leave AWS except through a 700-permission temp directory deleted on exit. Re-running it skips parameters that already match.

Rollback, at any point until step 3 has been past its 30 day window:

```sh
bash infra/secrets-to-ssm.sh rollback
```

It points every reference back at its Secrets Manager secret (restoring any scheduled for deletion) and redeploys the configuration.

## 3. Retire the secrets (a week after step 2)

```sh
DRY_RUN=1 bash infra/secrets-to-ssm.sh retire
bash infra/secrets-to-ssm.sh retire
```

Refuses to run while the service still references Secrets Manager. Schedules each source secret for deletion with a 30 day recovery window. Secrets Manager does not bill secrets scheduled for deletion, so the $6 a month stops here. After the window, drop the now unused `read-avazal-secrets` policy from the instance role. Before running it, give any other reader of these secrets `ssm:GetParameter` on the parameters instead: the `avazal-ci` policy `deploy-avazal-server` (not in this repository) reads `avazal/server/core/DATABASE_URL` for the `Deploy server` workflow, which is off while Actions is blocked.

From then on, add or change a server secret with `aws ssm put-parameter --type SecureString --overwrite --name /avazal/server/core/<NAME> --value <value>`. The next deploy attaches a new name; a changed value needs a deploy to reach running instances.

## 4. Role permissions (optional, $0)

```sh
DRY_RUN=1 bash infra/server.sh
bash infra/server.sh
```

Reconciles queues, the data key, the bucket, schedules and the instance role's policies, including `read-parameters`. It now defaults to `SKIP_COMPUTE=1` and `TASK_ROLE=AppRunnerAvazalInstanceRole`. With the old defaults, a plain run would have created a load balancer and Fargate service next to App Runner (+$16–25 a month) and rewritten the `alias/avazal-data` key policy to grant `avazal-server-task` instead of the App Runner role.

## 5. Leftovers (optional)

```sh
bash infra/cleanup-leftovers.sh                          # dry run of everything, prints evidence per item
DRY_RUN=0 bash infra/cleanup-leftovers.sh <item> ...    # applies only the items named
```

It never applies without `DRY_RUN=0` and at least one item name. Each item checks its own preconditions and keeps the resource when one fails.

| Item | What it does | Kept when | Undo | Saves |
| --- | --- | --- | --- | --- |
| `anpord` | deletes the two `/aws/apprunner/anpord-server/…` log groups (about 11 MB, no retention) and the unused `anpord-server` auto scaling configuration | the configuration is attached to a service | none; the logs are gone | ~$0 |
| `ecs-log-group` | deletes `/ecs/avazal-server` | it holds any bytes | recreate | $0 |
| `ecs-roles` | deletes `avazal-server-execution` and `avazal-server-task` with their policies | a role is the App Runner instance role or is named in the `alias/avazal-data` key policy (run step 4 first) | recreate with `SKIP_COMPUTE=0` | $0, smaller attack surface |
| `kms` | schedules deletion (30 days) of customer managed keys other than `alias/avazal-data` | the key has grants, CloudTrail shows a cryptographic call in the last 90 days, a secret or bucket uses it, or the key cannot be described | `aws kms cancel-key-deletion` within 30 days | $1 a month per key |
| `botcoin` | deletes the four `botcoin-*` IAM users (keys, policies, MFA), the `botcoin-hisco-ec2-role`, and the two `botcoin-*` buckets; a non-empty bucket gets a one-day expiry rule instead, so run the item again a day or two later to delete it | none | none for deleted users; the objects are gone once expired | S3 storage, removes four active access keys |
| `henry` | deletes the IAM user `henry` (console password last used Jun 21, one active key) | none | recreate | removes an unused console login |
| `avazal-ci-key` | deactivates the `avazal-ci` access key used least recently, leaving one active | only one key is active | `aws iam update-access-key --user-name avazal-ci --access-key-id <id> --status Active` | removes an unused active key |

`avazal-ci-key` only deactivates. Delete the key with `aws iam delete-access-key` after a week without breakage.
