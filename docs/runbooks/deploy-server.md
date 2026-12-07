# Server deploy runbook

The Workspace API and the Ledger API run as one AWS App Runner service (`avazal-server`, `us-east-2`, 1 vCPU, 2 GB) on `api.avazal.com`. The Ledger is mounted at `https://api.avazal.com/ledger` (`LEDGER_API_URL`, default in `packages/ledger/src/api/endpoints.ts`), with its MCP metadata at `/.well-known/oauth-protected-resource/ledger/mcp`; every other path is the Workspace ([api.md](../ledger/api.md#one-service-separate-products)). `ledger.avazal.com` is retired: the server no longer routes it to the Ledger. The web app on Vercel proxies `/api/*` and `/v1/*` to the Workspace and `/api/ledger/*` to `https://api.avazal.com/ledger`, so the API must be deployed before the web app that depends on it. The `avazal` GitHub App delivers webhooks to `https://api.avazal.com/ledger/github/events`; `https://api.avazal.com/webhooks/github/events` is the Workspace intake, not the App's registered URL.

## Deploy

`bash infra/deploy-server.sh` from a clean checkout of the commit to ship. It:

1. Builds `apps/server/Dockerfile` for `linux/amd64` (App Runner runs x86 only) and pushes `avazal-server:<commit>` to ECR, skipping the build when that tag is already there.
2. Plans the pending migrations (see [Migration order](#migration-order)) and refuses to deploy, before building or changing anything, if one would break the running revision. Then migrates the ledger journal (`packages/ledger/drizzle-ledger`) as `ledger_migrator` (SSM `/avazal/ledger-migrator/DATABASE_URL`), refusing any non-additive ledger migration not listed in its `breaking.json`, and re-projects links. Ledger migrations follow the same [order](#migration-order) as Workspace ones: an accepted drop waits for the new revision.
3. If a migration that runs before the update is listed in `packages/db/drizzle/data-loss.json`, first sets `WORKER_ENABLED=false` on the running service and waits for that rollout, so the old worker cannot write old-format rows into the rewritten tables while the migration runs. Then applies the migrations planned for before the update against the production database, using `DATABASE_URL` (SSM parameter `/avazal/server/core/DATABASE_URL`, falling back to the Secrets Manager secret) with the Neon pooler host swapped for the direct host.
4. Updates the App Runner service to the new image, sets `DATA_KMS_KEY_ID` from `alias/avazal-data` and `WORKER_ENABLED=true`, and adds a secret reference for every SSM parameter under `/avazal/server/core/` that the service does not reference yet (so a new secret such as `AXIOM_TOKEN` only needs `aws ssm put-parameter --type SecureString --name /avazal/server/core/AXIOM_TOKEN`). Parameters under `/avazal/ledger/` are added the same way as `LEDGER_<name>` (the ledger reads every setting with that prefix), and `LEDGER_DATA_KMS_ROLE_ARN` is set to `avazal-ledger-keys`. Every other variable and secret reference is kept as it is on the service.
5. Waits for the operation, then polls `https://api.avazal.com/healthz/deep`, and `https://api.avazal.com/ledger/healthz/deep` until each reports `ok` with `revision` equal to the commit, then applies the migrations planned for after the update.
6. On failure it points the service back at the previous image and exits non-zero. If step 3 stopped the worker and the deploy then fails or is interrupted, it turns the worker back on before exiting.

## Migration order

During a deploy the old revision keeps serving until App Runner switches traffic to the new one (about 2–3 minutes), and on a failed deploy it serves again. Every migration applied before the switch must therefore work with the old code, and every migration that removes something the old code reads must wait until the new code serves. On Nov 29 `0107_agent_connections` renamed `agent_runs.credential_id` while the old revision was still selecting it: 36 failed queries over 2.5 minutes. On Dec 5 the ledger's `0015_drop_retired_at` ran before an update that then failed, and the old revision, whose Drizzle `sources` table still listed the column, failed 99 queries over 16 minutes.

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

Knobs: `SKIP_BUILD=1 REVISION=<sha>` deploys an image already in ECR, `SKIP_MIGRATE=1` skips migrations, `ROLLBACK_ON_FAILURE=0` leaves a failed deploy in place for debugging, `KEEP_IMAGES` and `LOG_RETENTION_DAYS` change the two limits above.

If the Mac watcher is unavailable or the API is behind, an authorized operator can use **Actions → Deploy server → Run workflow** on `main` after confirming the revision to ship. This runs the same production deploy and migration script. On Dec 2, 2026, manual dispatches [34640ab](https://github.com/charlietlamb/avazal/actions/runs/46906592371), [f6ea0cc](https://github.com/charlietlamb/avazal/actions/runs/46941117241), and [8dc545f](https://github.com/charlietlamb/avazal/actions/runs/46941370915) completed the build/migrate/roll/health step; the [push run that day](https://github.com/charlietlamb/avazal/actions/runs/46958829952) skipped the deploy job. Push-triggered deploys require both a matching changed path and `SERVER_DEPLOY_ENABLED=true`; manual success does not verify that setting or the Mac watcher. Inspect the actual workflow deploy step and confirm `/healthz/deep` reports the intended revision.

The workflow uses the IAM user `avazal-ci` with the managed policy `deploy-avazal-server` from `infra/server.sh`. That policy can read `avazal/server/core/DATABASE_URL` and the ledger migrator URL, so anyone who can dispatch the workflow can migrate production.

Before a deploy whose migrations drop or truncate data (see `packages/db/drizzle/data-loss.json`), take a backup with `pg_dump` 18 (`/opt/homebrew/opt/postgresql@18/bin/pg_dump -Fc`) of the direct URL and check it restores into a scratch database.

## Web after the API

Vercel never builds the web app. `apps/web/vercel.json` turns off Git deployments for every branch, so pushes start no Vercel build machine and no cancelled "Ignored Build Step" deployments (those still billed Build CPU Minutes). `.github/workflows/deploy-web.yml` runs when a push to `main` changes `apps/web/package.json`; if the version changed it runs `vercel pull`, `vercel build --prod` on the GitHub runner and `vercel deploy --prebuilt --prod` once per Vercel project, `avazal` (www) and `avazal-demo` (demo.avazal.com, built with `VITE_DEMO_SITE=true` from its project env), so Vercel only receives the finished output. It needs the `VERCEL_TOKEN` repository secret (a token that can deploy both projects). Builds install only the web app's dependency graph (`bun install --filter @avazal/web`), not Electron, Playwright or the server.

To ship, bump the web version with `bun web:release` and merge the bump with the changes. The bump releases both: `deploy-web.yml` first calls `deploy-server.yml` (API rollout and health check at that commit), then deploys web only if the API did not fail. To redeploy without a bump, dispatch the workflow: `gh workflow run deploy-web.yml --ref main`, adding `-f api=false` to skip the API. Verify the matching deployment and its production alias independently: a completed build does not prove it is serving traffic. After an instant rollback, if the alias is still pinned, an authorized operator can promote the intended deployment with `vercel promote <deployment-url> --scope charlietlambs-projects` after the API is healthy. Background on build cost is in [Vercel build volume](infra-owner-actions.md#7-vercel-build-volume).

## Health

- `/healthz` answers `{"ok":true}` without touching dependencies. App Runner's health check uses it.
- `/healthz/deep` checks the database (`select 1`) and a KMS round trip: it generates a data key for scope `org:healthz` and unwraps it again, without storing anything. It reports `revision` (the image's `BUILD_REVISION`) and is cached for a minute, so it costs at most one KMS request pair a minute.

## Alarms

`bash infra/alarms.sh` (preview with `DRY_RUN=1`) creates or updates the SNS topic `avazal-server-alarms` in `us-east-2` and `us-east-1`, subscribes `ALARM_EMAIL` (default `charlie@avazal.com`; confirm each of the two emails AWS sends), and these CloudWatch alarms, which notify on alarm and on recovery. These are provisioning instructions, not evidence that the alarms or subscriptions are active. Verify the alarm definitions and subscription confirmations separately; neither a successful server rollout nor an in-repo definition proves alarm or watcher alert delivery.

| Alarm | Fires when |
| --- | --- |
| `avazal-server-uptime` (`us-east-1`) | Route 53 checkers in 3 regions fail `https://api.avazal.com/healthz/deep` (database and KMS included) for 3 minutes |
| `avazal-server-ledger-uptime` (`us-east-1`) | the same for `https://api.avazal.com/ledger/healthz/deep` (the ledger's database role and key role) |
| `avazal-server-5xx-count` | 25 or more 5xx responses in 5 minutes |
| `avazal-server-5xx-rate` | over 5% of requests are 5xx for two 5 minute windows (needs 20+ requests per window) |
| `avazal-server-memory-high` | average memory above 85% for 10 minutes |
| `avazal-server-cpu-high` | average CPU above 90% for 15 minutes |

The down signal is the external uptime check, not App Runner's `ActiveInstances`: App Runner publishes no `ActiveInstances` datapoint while the instance is idle, so an alarm on it with missing data as breaching would have fired 65 times between Nov 23 and 29 (idle gaps up to 15 minutes). Route 53 metrics only exist in `us-east-1`, hence the second topic. `/healthz/deep` is cached for a minute, so the checkers cost at most one database and KMS round trip a minute. `UPTIME_CHECK=0` skips it and leaves no alarm for a down server.

Re-run it after the service is recreated, since the App Runner alarms use the service ID. Cost: about $1.50 a month for the health check (App Runner in this account counts as an AWS endpoint: $0.50 basic, $1 for HTTPS) and $0.50 for five alarms. The checkers also send a request every few seconds, so App Runner bills active vCPU through the idle gaps it saw before (65 gaps of 5 to 15 minutes between Nov 23 and 29, already rare because Slack events arrive every ~28 seconds): up to about $4 a month more at 1 vCPU.

## Schedules and database cost

With Neon scale-to-zero set to five minutes, a query every five minutes or less can keep the compute active around the clock.

- `infra/server.sh` defines these EventBridge schedules (verify their live targets separately): `trigger-tick` every minute; `sweep-stale` and `chat-sweep` every 5 minutes; `renew-watches`, `extend-calendar-window`, `sweep-keys` and `prune-access-events` daily. Re-running it updates the rate of an existing schedule.
- The two 5 minute sweeps are safety nets for stuck work, so the worker skips them without touching the database unless some other query ran since the last sweep settled, or an hour passed. A skipped sweep still deletes its queue message.
- Scheduled sends and undo windows do not depend on the sweeps: each one is a delayed queue message.

## Rollback

`SKIP_BUILD=1 SKIP_MIGRATE=1 REVISION=<previous sha> bash infra/deploy-server.sh`. Images built before `/healthz/deep` existed (anything up to `7096bb8e`) fail that check, so roll back to them with `aws apprunner update-service` directly, changing only `ImageRepository.ImageIdentifier`. Migrations are not reversed: rolling back across a migration that changed columns the old code reads needs the pre-deploy backup restored too.

## Configuration

App Runner runs as `AppRunnerAvazalInstanceRole`; the ledger's KMS client assumes `avazal-ledger-keys`, which the data key allows only `ledger:*` scopes. A ledger that fails to start answers 503 under `api.avazal.com/ledger` and leaves the Workspace up. Provision or reconcile the roles' KMS, SQS, S3, SSM and schedule permissions and the CI deploy policy with `bash infra/server.sh` (preview with `DRY_RUN=1`); create the ledger's two database roles once with `bash infra/ledger-database.sh`. `server.sh` defaults to that role and to `SKIP_COMPUTE=1`; `SKIP_COMPUTE=0` would build the old Fargate stack (load balancer, ECS service, about $16–25 a month next to App Runner) and refuses to run unless `TASK_ROLE=avazal-server-task TASK_ROLE_SERVICE=ecs-tasks.amazonaws.com` are set too. Never set `AWS_ENDPOINT_URL*` in production; they point the SDKs at LocalStack.

Secrets are SSM Parameter Store `SecureString` parameters under `/avazal/server/core/`, encrypted with the AWS managed `aws/ssm` key and read by App Runner through the role's `read-parameters` policy (`ssm:GetParameters` on that path, `kms:Decrypt` via SSM). Standard parameters are free; the 15 Secrets Manager secrets they replace cost $6 a month. One-time move and rollback: [infra owner actions](infra-owner-actions.md).
