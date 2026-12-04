# Server deploy runbook

The API runs on AWS App Runner (`avazal-server`, `us-east-2`) behind `api.avazal.com`. The web app on Vercel proxies `/api/*` and `/v1/*` to it, so the API must be deployed before the web app that depends on it.

## Deploy

An authorized operator runs the [deploy script](../../infra/deploy-server.sh) with `bash infra/deploy-server.sh` from a clean checkout of the commit to ship. For a local deploy of `main`, use a clean, up-to-date main checkout (on Charlie's Mac, `~/Documents/avazal/core`) confirmed at the intended revision. The [main watcher](../development/local-desktop.md#following-main)'s `bun main:watch deploy` is not a pinned, server-only deploy: it fetches the latest `origin/main`, also builds the installed desktop app, and can restart it when it is not frontmost. The deploy script:

1. Plans the pending migrations (see [Migration order](#migration-order)) and refuses to deploy, before building or changing anything, if one would break the running revision.
2. Builds `apps/server/Dockerfile` for `linux/amd64` (App Runner runs x86 only) and pushes `avazal-server:<commit>` to ECR, skipping the build when that tag is already there.
3. If a migration that runs before the update is listed in `packages/db/drizzle/data-loss.json`, first sets `WORKER_ENABLED=false` on the running service and waits for that rollout. This stops the old worker from writing old-format rows, but the HTTP API still serves and may write. Then applies the migrations planned for before the update against the production database, using `DATABASE_URL` (SSM parameter `/avazal/server/core/DATABASE_URL`, falling back to the Secrets Manager secret) with the Neon pooler host swapped for the direct host.
4. Updates the App Runner service to the new image, sets `DATA_KMS_KEY_ID` from `alias/avazal-data` and `WORKER_ENABLED=true`, and adds secret references for new SSM names directly under `/avazal/server/core/`. Existing references and other runtime variables are preserved. For adding or updating a parameter, see [Retire the secrets](infra-owner-actions.md#5-retire-the-secrets-a-week-after-step-4).
5. Waits for the operation, then polls `https://api.avazal.com/healthz/deep` until it reports `ok` with `revision` equal to the commit, then applies the migrations planned for after the update.
6. The script attempts to restore the previous image only after App Runner returns an update operation ID and either the operation or deep health check fails, and only if the image changed and `ROLLBACK_ON_FAILURE=1` (the default). The deploy still exits non-zero; verify both the image and start command using [Rollback](#rollback). If step 3 stopped the worker and the deploy fails or is interrupted, it tries to turn the worker back on before exiting. If a migration scheduled after health fails, the new image is already serving; investigate, then retry from the same checkout with `SKIP_BUILD=1 REVISION=<new sha> bash infra/deploy-server.sh`. No automatic rollback reverses a migration.

## Migration order

During a deploy the old revision keeps serving until App Runner switches traffic to the new one (about 2–3 minutes), and on a failed deploy it serves again. Every migration applied before the switch must therefore work with the old code, and every migration that removes something the old code reads must wait until the new code serves. On Nov 29 `0107_agent_connections` renamed `agent_runs.credential_id` while the old revision was still selecting it: 36 failed queries over 2.5 minutes.

`infra/migrations.sh` classifies each pending migration from its SQL and the previous snapshot:

| Class | Statements | When it runs |
| --- | --- | --- |
| expand | `CREATE`, `ADD COLUMN` that is nullable or has a default, `ADD CONSTRAINT` (FK, unique, check), `DROP NOT NULL`, `DROP CONSTRAINT`/`INDEX`, data `UPDATE`/`INSERT`/`DELETE`/`TRUNCATE` | before the update |
| contract | `DROP TABLE`/`TYPE`/`VIEW`/…, `DROP COLUMN` of a nullable or defaulted column | after the new revision is healthy |
| breaking | `RENAME`, column type changes, `SET NOT NULL`, `DROP DEFAULT`, `ADD COLUMN … NOT NULL` without a default, `DROP COLUMN` of a `NOT NULL` column without a default (the new code no longer writes it) | blocks the deploy |

A migration file that both adds and drops is `mixed` and blocks too, as does a contract migration followed by an expand one in the same deploy (deploy the expand one first). The classifier reads statements, not intent, so two cases need a human: a new `CHECK`, `UNIQUE` or foreign key runs before the update and rejects any row the old code still writes that breaks it, and dropping a unique index or constraint also runs before the update and breaks an old `ON CONFLICT` upsert that targets it. Ship the code that satisfies (or stops using) the constraint first, then the migration. To change a column without an error window, split it across deploys:

1. Expand: add the new column, table or name (nullable or with a default), backfill it, and ship code that writes both and reads the new one.
2. Contract, in a later deploy: drop the old column. Make a `NOT NULL` column nullable (`DROP NOT NULL`) in the expand step before dropping it.

When a short burst of errors is acceptable (nothing uses the feature yet), list the tag in `packages/db/drizzle/breaking.json` with the reason instead; the whole batch then runs before the update. `bun run test` runs `bash infra/migrations.sh check`, which fails for any breaking or mixed migration missing from that file, so this shows up in the PR rather than at deploy time. `bash infra/migrations.sh plan <applied count>` prints what a deploy would do from a given point.

The deploy script attempts to reconcile the following. These are repository targets, not a live configuration check:

- The App Runner health check: `HTTP /healthz` every 5s, 5s timeout, healthy after 1 pass, unhealthy after 6 misses. A stall has to last about 30 seconds before App Runner replaces the instance; with 3 misses a 5 second event-loop stall killed the only instance.
- 30 day retention on every log group under `/aws/apprunner/avazal-server/`. App Runner creates these without retention.
- The ECR lifecycle policy (untagged images expire after a day, keep the newest 10). ECR evaluates it about once a day, which at 30 deploys a day leaves 40+ images of 700 MB, so after a healthy deploy the script also deletes images beyond the newest 10, never the deployed or previous one.

Knobs: `SKIP_BUILD=1 REVISION=<full image tag>` deploys an image already in ECR. `REVISION` only sets the tag and expected health revision; it does not check out code. `SKIP_MIGRATE=1` skips migration planning, application, and worker quiescing. `ROLLBACK_ON_FAILURE=0` disables the script's previous-image update, not App Runner's own rollback. `KEEP_IMAGES` and `LOG_RETENTION_DAYS` change the two limits above.

If the Mac watcher is unavailable or the API is behind, an authorized operator can use **Actions → Deploy server → Run workflow** on `main` after confirming the revision to ship. This runs the same production deploy and migration script. On Dec 2, 2026, manual dispatches [34640ab](https://github.com/charlietlamb/avazal/actions/runs/46906592371), [f6ea0cc](https://github.com/charlietlamb/avazal/actions/runs/46941117241), and [8dc545f](https://github.com/charlietlamb/avazal/actions/runs/46941370915) completed the build/migrate/roll/health step; the [push run that day](https://github.com/charlietlamb/avazal/actions/runs/46958829952) skipped the deploy job. Push-triggered deploys require both a matching changed path and `SERVER_DEPLOY_ENABLED=true`; manual success does not verify that setting or the Mac watcher. Inspect the actual workflow deploy step and confirm `/healthz/deep` reports the intended revision.

The workflow uses the IAM user `avazal-ci`, whose inline policy `deploy-avazal-server` is not managed in this repository. That policy can read `avazal/server/core/DATABASE_URL`, so anyone who can dispatch the workflow can migrate production.

Before a deploy whose migrations drop or truncate data (see `packages/db/drizzle/data-loss.json`), take a backup with `pg_dump` 18 (`/opt/homebrew/opt/postgresql@18/bin/pg_dump -Fc`) of the direct URL and check it restores into a scratch database.

## Landing a verified change

1. Before landing, pass the [local checks](../../AGENTS.md) and the smallest [E2E tier](../development/cloud-e2e.md#tiers) that covers the change. For behavior changes, point to a test that asserts the behavior, not just a green runner. If required verification is missing or fails, leave the change at a PR and say what is missing; don't land it. Follow the normal review route; these checks do not authorize landing or a production deploy. [Change requests](change-requests.md#nothing-reaches-main-unreviewed) always stop at a PR.
2. Before an authorized landing, run `git fetch origin main` and compare the reviewed change against current `origin/main`. If main advances and the landing is rejected or the reviewed revision needs to change, bring the branch up to date, rerun the affected checks, and recheck release ordering before retrying. Leave a change with a pending [data-loss entry](../../packages/db/drizzle/data-loss.json) at a PR for the owner and the backup step; don't dispatch that migration from QA.
3. If the web change needs new API behavior, ship backward-compatible API changes first. Prefer landing the API on `main` without the web version bump. Before enabling the web release, confirm both the deploy step's success and [deep health](#health) on the intended revision. Use [expand/contract migrations](#migration-order) so the old API can keep serving during rollout.
4. For server changes that did not deploy before landing, verify the watcher or workflow deployed the landed revision; if necessary, an authorized operator can dispatch `gh workflow run deploy-server.yml --ref main`. A successful push or skipped workflow is not deploy evidence. Never force-push `main`.
5. If dispatch is unavailable, finish independent work. Only ship web changes that work against both the running and the new API; otherwise keep the dependent release at a PR and explain the ordering. In **Local follow-ups**, name the blocked command, intended revision, and the authorized [local deploy](#deploy) and [deep health](#health) checks. After landing, rerun the smallest covering spec from a fresh `origin/main` and verify the intended revision if the server was deployed. Report the landed revision, migration and deployment status, and what passed.

If the landed change breaks production, revert the code with a new commit, never reset or force-push `main`. Follow [rollback](#rollback) for the API and use a forward migration when a code revert is insufficient.

For an explicitly authorized branch-first deploy, dispatch against a pushed branch or an authorized immutable tag, not a local name or raw SHA. Check `git ls-remote --heads origin "refs/heads/$BRANCH"` against the reviewed commit before `gh workflow run deploy-server.yml --ref "$BRANCH"`. The [workflow](../../.github/workflows/deploy-server.yml) checks out the dispatch revision and deploys to **production** even on a branch. The branch can move between the ref check and dispatch. If an exact commit must ship, use the authorized [local deploy](#deploy) from a clean checkout of that commit or dispatch from an authorized immutable tag after checking that the remote tag resolves to the reviewed commit (the peeled commit for an annotated tag). Compare the dispatched run’s head SHA with the reviewed commit. On a mismatch, stop the release and verify what reached production; the mismatch check does not prevent a rollout. Verify the successful **Build, migrate, roll App Runner and check health** step, and the exact revision from deep health before releasing dependent web changes. If the reviewed revision changes, verify the new remote ref and repeat any necessary branch-first deploy. The script prints `deployed` before post-rollout migrations finish; that message alone is not success. The workflow serializes GitHub runs, not local deploys. Coordinate with the Mac watcher and other deploy operators: the watcher can replace a branch revision with `main`. Recheck deep health immediately before releasing dependent web changes.

## Web after the API

The repository configures a version gate for eligible production and preview branches: `scripts/vercel/ignore-build.sh` skips builds when `apps/web/package.json` has the same version as the previous deployment commit (or the parent commit if the previous SHA is unavailable). It builds when the version changes or the previous version cannot be read. The deployment config excludes `charlie/`, `claude/`, `devin/` and `hoplite/` branches.

To ship web, bump its version with `bun web:release` and merge the bump with the changes. Verify the matching deployment and its production alias independently: a completed build does not prove it is serving traffic. After an instant rollback, if the alias is still pinned, an authorized operator can promote the intended deployment with `vercel promote <deployment-url> --scope charlietlambs-projects` after the API is healthy. For an intentional rebuild without a version bump, see [Vercel build volume](infra-owner-actions.md#7-vercel-build-volume).

## Health

- `/healthz` answers `{"ok":true}` without touching dependencies. App Runner's health check uses it.
- `/healthz/deep` checks the database (`select 1`) and a KMS round trip: it generates a data key for scope `org:healthz` and unwraps it again, without storing anything. It returns `ok`, `revision` (the image's `BUILD_REVISION`), `database` and `kms`; a failed probe returns HTTP 503. The checks are cached for a minute per server process. Require `ok: true` and the exact expected revision, then confirm deploy completion separately: neither probe verifies whether the migrations scheduled after rollout finished.

## Read-only production diagnosis

When provisioned for the approved QA environment, the `avazal-agent-readonly` identity uses `AWS_READONLY_ACCESS_KEY_ID`, `AWS_READONLY_SECRET_ACCESS_KEY` and `AWS_READONLY_REGION` from the [E2E secret file](../development/cloud-e2e.md#secrets). Map them to the standard AWS variables for one diagnostic command only, so the hermetic stack keeps using local S3 and SQS. Intended reads include App Runner services and operations, CloudWatch logs/Insights and metrics, X-Ray, and ECR, SQS, S3 and IAM metadata. This is not a deployment identity and must not be used to read S3 objects, queue messages, Secrets Manager values, or SSM parameters, or to decrypt with KMS.

Find the current service ID in App Runner, then use its [CloudWatch log groups](https://docs.aws.amazon.com/apprunner/latest/dg/monitor-cwl.html) under `/aws/apprunner/avazal-server/<service-id>/` in `us-east-2`. The `service` group has deploy and health events; `application` has server logs. With `APP_LOG_GROUP` set to the current application group, query a narrow window using AWS CLI v2, [ignoring configured local endpoints](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-envvars.html):

```bash
bash scripts/e2e/with-secrets.sh e2e -- bash -c '
  unset AWS_SESSION_TOKEN AWS_SECURITY_TOKEN
  AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true AWS_ACCESS_KEY_ID="${AWS_READONLY_ACCESS_KEY_ID:?Missing read-only access key ID}" \
  AWS_SECRET_ACCESS_KEY="${AWS_READONLY_SECRET_ACCESS_KEY:?Missing read-only secret access key}" \
  AWS_REGION="${AWS_READONLY_REGION:?Missing read-only region}" AWS_DEFAULT_REGION="$AWS_READONLY_REGION" \
  aws logs filter-log-events --log-group-name "$1" \
    --start-time "$(( ($(date +%s) - 900) * 1000 ))" --filter-pattern "\"level=WARN\""
' _ "${APP_LOG_GROUP:?Set the current application log group}"
```

Keep output private and redact sensitive log fields before sharing. Confirm the deployed revision with [deep health](#health); a healthy response on the old revision does not prove a rollout.

## Alarms

The [alarms script](../../infra/alarms.sh), `bash infra/alarms.sh` (preview with `DRY_RUN=1`, which still reads AWS), configures the SNS topic `avazal-server-alarms` in `us-east-2` and, with uptime monitoring enabled, `us-east-1`. It subscribes `ALARM_EMAIL` (default `charlie@avazal.com`; confirm the email from each region) and reconciles CloudWatch alarms that notify on alarm and recovery. The table lists baseline alarms; see the [owner’s alarms runbook](infra-owner-actions.md#2-alarms-3-to-5-a-month) for the additional container-exit, dead-letter queue and sync-backlog alarms. Check alarm definitions, actions and SNS subscription confirmation in both configured regions. Verify the Mac watcher's SNS publish path separately; neither a successful server rollout nor an in-repo definition proves alerts arrive.

| Alarm | Fires when |
| --- | --- |
| `avazal-server-uptime` (`us-east-1`) | Route 53 checkers in 3 regions fail `https://api.avazal.com/healthz/deep` (database and KMS included) for 3 minutes |
| `avazal-server-5xx-count` | 25 or more 5xx responses in 5 minutes |
| `avazal-server-5xx-rate` | over 5% of requests are 5xx for two 5 minute windows (needs 20+ requests per window) |
| `avazal-server-memory-high` | average memory above 85% for 10 minutes |
| `avazal-server-cpu-high` | average CPU above 90% for 15 minutes |

The DLQ alarms use the maximum approximate visible-message count over five minutes: at least one visible message is enough. Missing metric data does not trigger them.

The down signal is the external uptime check, not App Runner's `ActiveInstances`: App Runner publishes no `ActiveInstances` datapoint while the instance is idle, so an alarm on it with missing data as breaching would have fired 65 times between Nov 23 and 29 (idle gaps up to 15 minutes). Route 53 metrics only exist in `us-east-1`, hence the second topic. `/healthz/deep` is cached for a minute per process to limit database and KMS checks. `UPTIME_CHECK=0` skips provisioning or updating the uptime check and alarm; it does not remove existing resources. Without the uptime alarm there is no dedicated down-server signal.

Re-run it after the service is recreated, since the App Runner alarms and the container-exit log filter use the service ID. The baseline cost estimate was about $1.50 a month for the health check (App Runner in this account counts as an AWS endpoint: $0.50 basic, $1 for HTTPS) and $0.50 for five baseline alarms; the current script adds the alarms in the owner runbook. The script reuses an existing Route 53 health check matching the host and path without changing its settings, so verify the reused check as well as the alarm. The checkers also send a request every few seconds, so App Runner bills active vCPU through the idle gaps it saw before (65 gaps of 5 to 15 minutes between Nov 23 and 29, already rare because Slack events arrive every ~28 seconds): up to about $2 a month more at 0.5 vCPU.

## Schedules and database cost

With Neon scale-to-zero set to five minutes, a query every five minutes or less can keep the compute active around the clock.

- `infra/server.sh` defines these EventBridge schedules (verify their live targets separately): `trigger-tick` every minute, `sweep-stale` and `chat-sweep` every 5 minutes, and `renew-watches`, `extend-calendar-window`, `sweep-keys` and `prune-access-events` daily. Re-running it reconciles existing schedules.
- The two 5 minute sweeps are safety nets for stuck work, so the worker skips them without touching the database unless some other query ran since the last sweep settled, or an hour passed. A skipped sweep still deletes its queue message.
- Scheduled sends and undo windows do not depend on the sweeps: each one is a delayed queue message.

## Rollback

Before deploying, record the current App Runner image and effective start command as a pair, especially when changing the Dockerfile's `CMD`. Record the image’s default command if the service has no override. Both manual and automatic rollback read the target image tag's `CMD` from its Dockerfile in Git. If the script cannot read it, it keeps the service's current start command; when no override is set, App Runner uses the image's own Dockerfile default. The Actions checkout is shallow, so the previous commit may not be available and automatic rollback can pair the old image with the new start command. A successful rollback operation alone does not verify the command or deep health.

For a manual rollback, confirm that the target image still exists and that the current schema works with it. Make the target commit available in the checkout running the script and verify that `git show "<previous sha>:apps/server/Dockerfile"` returns the expected `CMD`. Then run `SKIP_BUILD=1 SKIP_MIGRATE=1 REVISION=<previous sha> bash infra/deploy-server.sh`, using the full SHA from the previous image tag. This and the automatic rollback reuse the normal image update: they keep current environment settings and secret references, add missing SSM references, set the current KMS key, and enable the worker. They do not restore a prior configuration snapshot. Confirm the App Runner image and start command and check [deep health](#health) for the previous revision.

For either manual or automatic rollback, if the target Dockerfile is unavailable, the start command does not match, or the image predates `/healthz/deep` (through `7096bb8e`), recover with the recorded image/command pair in one authorized `aws apprunner update-service` call. Preserve the rest of the source configuration and set `ImageRepository.ImageIdentifier` together with the matching `ImageRepository.ImageConfiguration.StartCommand`; do not assume omitting a start command clears an existing override. Verify the operation and the resulting pair, then use deep health for images that support it; for older images, verify `/healthz` and run an API smoke test. Migrations are not reversed. If the old code needs a changed column, coordinate schema recovery from the pre-deploy backup before pointing traffic at it.

## Configuration

App Runner runs as `AppRunnerAvazalInstanceRole`. Provision or reconcile its KMS, SQS, S3, SSM and schedule permissions with `bash infra/server.sh` (preview with `DRY_RUN=1`). It defaults to that role and to `SKIP_COMPUTE=1`. Any other `SKIP_COMPUTE` value selects the old Fargate stack (load balancer, ECS service, about $16–25 a month next to App Runner) and requires `TASK_ROLE_SERVICE=ecs-tasks.amazonaws.com`. If intentionally rebuilding Fargate, also set `TASK_ROLE=avazal-server-task`; the script does not enforce the role name. Never set `AWS_ENDPOINT_URL*` in production; they point the SDKs at LocalStack.

Secrets are SSM Parameter Store `SecureString` parameters under `/avazal/server/core/`, encrypted with the AWS managed `aws/ssm` key and read by App Runner through the role's `read-parameters` policy (`ssm:GetParameters` on that path, `kms:Decrypt` via SSM). Standard parameters are free; the 15 Secrets Manager secrets they replace cost $6 a month. One-time move and rollback: [infra owner actions](infra-owner-actions.md).
