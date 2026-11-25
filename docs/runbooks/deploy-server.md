# Server deploy runbook

The API runs on AWS App Runner (`avazal-server`, `us-east-2`) behind `api.avazal.com`. The web app on Vercel proxies `/api/*` and `/v1/*` to it, so the API must be deployed before the web app that depends on it.

## Deploy

`bash infra/deploy-server.sh` from a clean checkout of the commit to ship. It:

1. Builds `apps/server/Dockerfile` for `linux/amd64` (App Runner runs x86 only) and pushes `avazal-server:<commit>` to ECR, skipping the build when that tag is already there.
2. If a pending migration is listed in `packages/db/drizzle/data-loss.json`, first sets `WORKER_ENABLED=false` on the running service and waits for that rollout, so the old worker cannot write old-format rows into the rewritten tables while the migration runs. Then runs `drizzle-kit migrate` against the production database, using `avazal/server/core/DATABASE_URL` from Secrets Manager with the Neon pooler host swapped for the direct host.
3. Updates the App Runner service to the new image, sets `DATA_KMS_KEY_ID` from `alias/avazal-data` and `WORKER_ENABLED=true`, and adds a secret reference for every secret under `avazal/server/core/` that the service does not reference yet (so a new secret such as `AXIOM_TOKEN` only needs creating in Secrets Manager). Every other variable and secret reference is kept as it is on the service.
4. Waits for the operation, then polls `https://api.avazal.com/healthz/deep` until it reports `ok` with `revision` equal to the commit.
5. On failure it points the service back at the previous image and exits non-zero. If step 2 stopped the worker and the deploy then fails or is interrupted, it turns the worker back on before exiting.

Every deploy also reconciles, without failing the deploy if a call is denied:

- The App Runner health check: `HTTP /healthz` every 5s, 5s timeout, healthy after 1 pass, unhealthy after 6 misses. A stall has to last about 30 seconds before App Runner replaces the instance; with 3 misses a 5 second event-loop stall killed the only instance.
- 30 day retention on every log group under `/aws/apprunner/avazal-server/`. App Runner creates these without retention.
- The ECR lifecycle policy (untagged images expire after a day, keep the newest 10). ECR evaluates it about once a day, which at 30 deploys a day leaves 40+ images of 700 MB, so after a healthy deploy the script also deletes images beyond the newest 10, never the deployed or previous one.

Knobs: `SKIP_BUILD=1 REVISION=<sha>` deploys an image already in ECR, `SKIP_MIGRATE=1` skips migrations, `ROLLBACK_ON_FAILURE=0` leaves a failed deploy in place for debugging, `KEEP_IMAGES` and `LOG_RETENTION_DAYS` change the two limits above.

The `Deploy server` workflow runs the same script. It runs on `workflow_dispatch`, and on every push to `main` once the repository variable `SERVER_DEPLOY_ENABLED` is `true`. It uses the IAM user `avazal-ci`, whose inline policy `deploy-avazal-server` is not managed in this repository. That policy can read `avazal/server/core/DATABASE_URL`, so anyone who can dispatch the workflow can migrate production.

Before a deploy whose migrations drop or truncate data (see `packages/db/drizzle/data-loss.json`), take a backup with `pg_dump` 18 (`/opt/homebrew/opt/postgresql@18/bin/pg_dump -Fc`) of the direct URL and check it restores into a scratch database.

## Web after the API

Vercel builds every push to `main`. Production stays on whatever deployment was promoted last after an instant rollback, so after the API is healthy run `vercel promote <deployment-url> --scope charlietlambs-projects` for the matching `main` deployment.

## Health

- `/healthz` answers `{"ok":true}` without touching dependencies. App Runner's health check uses it.
- `/healthz/deep` checks the database (`select 1`) and a KMS round trip: it generates a data key for scope `org:healthz` and unwraps it again, without storing anything. It reports `revision` (the image's `BUILD_REVISION`) and is cached for a minute, so it costs at most one KMS request pair a minute.

## Alarms

`bash infra/alarms.sh` creates or updates the SNS topic `avazal-server-alarms`, subscribes `ALARM_EMAIL` (default `charlie@avazal.com`; confirm the email AWS sends), and these CloudWatch alarms, which notify on alarm and on recovery:

| Alarm | Fires when |
| --- | --- |
| `avazal-server-5xx-count` | 25 or more 5xx responses in 5 minutes |
| `avazal-server-5xx-rate` | over 5% of requests are 5xx for two 5 minute windows (needs 20+ requests per window) |
| `avazal-server-no-active-instances` | `ActiveInstances` is 0, or missing, for 5 minutes straight |
| `avazal-server-memory-high` | average memory above 85% for 10 minutes |
| `avazal-server-cpu-high` | average CPU above 90% for 15 minutes |

Re-run it after the service is recreated, since the alarms use the service ID. Alarms cost about $0.60 a month.

`UPTIME_CHECK=1 bash infra/alarms.sh` also adds a Route 53 HTTPS health check on `https://api.avazal.com/healthz/deep` from outside AWS, every 30s, and an `avazal-server-uptime` alarm in `us-east-1` (Route 53 metrics only exist there) with its own topic and subscription. That costs about $2.85 a month ($0.75 health check, $2 HTTPS, $0.10 alarm).

## Schedules and database cost

Neon suspends the compute after 5 minutes without a query, so anything that queries on a timer every 5 minutes or less keeps it billed around the clock.

- `infra/server.sh` keeps these EventBridge schedules: `sweep-stale` and `chat-sweep` every 5 minutes, `renew-watches`, `extend-calendar-window` and `sweep-keys` daily. Re-running it updates the rate of an existing schedule.
- The two 5 minute sweeps are safety nets for stuck work, so the worker skips them without touching the database unless some other query ran since the last sweep settled, or an hour passed. A skipped sweep still deletes its queue message.
- Scheduled sends and undo windows do not depend on the sweeps: each one is a delayed queue message.

## Rollback

`SKIP_BUILD=1 SKIP_MIGRATE=1 REVISION=<previous sha> bash infra/deploy-server.sh`. Images built before `/healthz/deep` existed (anything up to `7096bb8e`) fail that check, so roll back to them with `aws apprunner update-service` directly, changing only `ImageRepository.ImageIdentifier`. Migrations are not reversed: rolling back across a migration that changed columns the old code reads needs the pre-deploy backup restored too.

## Configuration

App Runner runs as `AppRunnerAvazalInstanceRole`. Provision or reconcile its KMS, SQS, S3 and schedule permissions with `TASK_ROLE=AppRunnerAvazalInstanceRole TASK_ROLE_SERVICE=tasks.apprunner.amazonaws.com SKIP_COMPUTE=1 bash infra/server.sh` (preview with `DRY_RUN=1`). Never set `AWS_ENDPOINT_URL*` in production; they point the SDKs at LocalStack.
