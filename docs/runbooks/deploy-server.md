# Server deploy runbook

The Workspace API and the Ledger API run as one AWS App Runner service (`avazal-server`, `us-east-2`, 1 vCPU, 2 GB) on `api.avazal.com`. The Ledger is the Avazal API at the root of `https://api.avazal.com` (origin from `LEDGER_API_URL`, default in `packages/ledger/src/api/endpoints.ts`): `POST /v1/<resource>.<verb>`, `/v1/openapi.json`, MCP at `/mcp` with metadata at `/.well-known/oauth-protected-resource/mcp`, `/api/ledger/*`, `/github/events`, `/linear/events`, `/slack/events` and `/webhooks/in/<sourceId>` (`apps/ledger-api/src/ledger-mount.ts`). The Workspace keeps every other path: its public API and MCP at `/workspace/v1` and `/workspace/mcp`, its app routes under `/v1/` and its provider intake under `/webhooks/`. The old `/ledger` prefix only redirects reads (308) and accepts provider webhook POSTs until their registered URLs move. The web app on Vercel proxies `/api/*`, `/v1/*` and `/workspace/*` to the Workspace and `/api/ledger/*` to the Ledger, so the API must be deployed before the web app that depends on it.

## Deploy

`bash infra/deploy-server.sh` from a clean checkout of the commit to ship. It:

1. Builds `apps/server/Dockerfile` for `linux/amd64` (App Runner runs x86 only) and pushes `avazal-server:<commit>` to ECR, skipping the build when that tag is already there.
2. Plans the pending migrations (see [Migration order](#migration-order)) and refuses to deploy, before building or changing anything, if one would break the running revision. Then migrates the ledger journal (`packages/ledger/drizzle-ledger`) as `ledger_migrator` (`LEDGER_MIGRATOR_DATABASE_URL` from Infisical `prod` `/deploy`), refusing any non-additive ledger migration not listed in its `breaking.json`, and re-projects links. Ledger migrations follow the same [order](#migration-order) as Workspace ones: an accepted drop waits for the new revision.
3. If a migration that runs before the update is listed in `packages/db/drizzle/data-loss.json`, first sets `WORKER_ENABLED=false` on the running service and waits for that rollout, so the old worker cannot write old-format rows into the rewritten tables while the migration runs. Then applies the migrations planned for before the update against the production database, using `DATABASE_URL` (Infisical `prod` `/app`) with the Neon pooler host swapped for the direct host.
4. Updates the App Runner service to the new image, sets `DATA_KMS_KEY_ID` from `alias/avazal-data`, `WORKER_ENABLED=true`, `LEDGER_DATA_KMS_ROLE_ARN` (`avazal-ledger-keys`) and `INFISICAL_MACHINE_IDENTITY_ID`, and removes every runtime secret reference: the image loads its secrets from Infisical when it starts (see [Secrets](#secrets)). Every other variable is kept as it is on the service.
5. Waits for the operation, then polls `https://api.avazal.com/healthz/deep` until it reports `ok` with `revision` and `ledger.revision` equal to the commit, then applies the migrations planned for after the update.
6. On failure it points the service back at the previous image, with the secret references it had, and exits non-zero. If step 3 stopped the worker and the deploy then fails or is interrupted, it turns the worker back on before exiting.

## Staff dashboard (explicit rollout)

The staff host serves its own UI from App Runner, not from the web/Vercel project. The browser gets aggregate HTML only. Until the restricted metrics role is configured and the host is routed, leave the dashboard disabled. Do not ship or activate it until the exact candidate and any pending migrations or release contents have been reviewed.

1. An authorized operator gets the existing service ARN, then associates the custom domain: `aws apprunner associate-custom-domain --region us-east-2 --service-arn "$SERVICE_ARN" --domain-name admin.avazal.com --no-enable-www-subdomain`. Replace the Vercel-facing record for **admin only** with the App Runner DNS target and publish its validation records. Confirm `aws apprunner describe-custom-domains --region us-east-2 --service-arn "$SERVICE_ARN"` reports `active`, HTTPS works, and App Runner passes the original host. DNS resolution alone is not evidence of a configured host. Do not route the Vercel project or trust forwarded host headers as an admin alias.
2. Staff use the existing Workspace sign-in on `www.avazal.com`. The web API proxy forwards the sign-in entry point to the server. Better Auth transfers the existing session to the admin host with a short-lived, single-use token, a host-only cookie, and no separate Google client or staff session key. The admin guard checks the current session and a verified, exact `avazal.com` email domain before serving any data.
3. On PostgreSQL 16 or later, as an operator allowed to manage the metrics role and own the aggregate functions, bootstrap after the auth and Ledger schemas are present. Set `STAFF_APP_ROLE` to the non-superuser login used by the existing server `DATABASE_URL` pool. Use a separate bootstrap operator so this login does not acquire the metrics role’s admin option when the role is created. Generate SQL from the exact release checkout with `bun run --cwd apps/server --silent staff:bootstrap-sql "$STAFF_APP_ROLE" > /tmp/avazal-staff-bootstrap.sql`, then apply it with `psql "$STAFF_DB_OWNER_DIRECT_URL" -X -1 -v ON_ERROR_STOP=1 -f /tmp/avazal-staff-bootstrap.sql`. Reapply after changes to the aggregate definitions. This is an explicit bootstrap, not an application migration. It disables the legacy metrics login and clears its password, so schedule cutover before applying it if the previous dashboard still uses it. No `STAFF_DATABASE_URL` or additional pool is needed.
   - The app login must have an explicit SET-only membership, not inherit the metrics privileges or be able to grant membership. From the actual app login, verify that `BEGIN READ ONLY; SET LOCAL ROLE avazal_staff_metrics;` can run both aggregate functions. Use separate transactions to verify that direct customer table reads and reads of the private workspace-label key fail. Roll back each transaction and verify the login identity is restored. The metrics role must not own objects, belong to other roles, or be able to access customer tables or unrelated security-definer functions. If effective PUBLIC grants violate the boundary, review them without removing privileges other roles need.
   - Startup disables the dashboard if verification fails, and each read checks the boundary again before querying. The role limits the application's fixed metrics queries; it is not a sandbox for arbitrary SQL executed with the server's login.
4. If enabling product analytics, create a separate Databuddy website and website-scoped `track:events` key. Set `PRODUCT_DATABUDDY_WEBSITE_ID` and `PRODUCT_DATABUDDY_API_KEY` in Infisical `prod` under `/observability`, never in a Vercel `VITE_*` variable. Leave both unset until the vendor is ready. This best-effort feed counts successful Inbox mark/unmark and Workspace sends from the authenticated website, not views, unique visitors or sessions. It emits one fixed event with an action enum, and respects browser DNT/GPC. Marketing stays separate and does not identify signed-in users; admin has no tracking.
5. Deploy using the [deploy skill](../../.agents/skills/deploy/SKILL.md) and verify the intended revision at `https://api.avazal.com/healthz/deep`. Verify that signed-out browsers reach app sign-in, unverified and non-company accounts get a 403, and a verified company account sees aggregate data and can sign out. Verify isolation from alternate hosts. Keep cookies and customer information out of smoke-test logs.

Revoke the app session when offboarding staff; suspending the account at the identity provider alone does not revoke an existing app session. To disable the dashboard, revoke the metrics role membership from the app login and roll the service. To disable product delivery, remove the Databuddy key and roll. Access logs record only the action and outcome.

### Metric semantics

Workspaces include all current organizations because there is no customer/internal flag; distinct members deduplicate current membership across them. Coverage is limited to enabled shared Slack and GitHub App sources, active installs, and recording targets. Slack requires a known, unpaused, unrestricted channel; restricted scopes, private sources and DMs are excluded. Missing inventory for a potentially eligible Slack recording target makes Slack channel counts and workspace activity unavailable without masking a complete GitHub repository count. GitHub counts recording repositories, not installation inventory.

Activity covers the seven completed UTC days. Captured messages and external milestones use `occurred_at` on the current unerased version of each qualifying logical event. Slack message posts exclude edits; milestones are not the full intake stream. Shared Inbox counts use current asks whose first and last events are both eligible and unerased. Creation uses the first event's `occurred_at`; the done count is the subset of those new items with a current, non-dismissed explicit done mark covering the latest event. It does not say when the mark was made or infer resolution.

Confirmed trigger sends count successful settled Slack trigger deliveries with an eligible triggering event and a matching send log for the exact recording channel and install. The UTC window uses `ledger.bot_messages.sent_at`, not settlement time. This does not count DMs, private or restricted destinations, unrecorded channels, in-app deliveries, failed or unknown outcomes, or general Workspace messages. If a potentially qualifying settlement for a fire created before the window closed has no matching send log, the count is unavailable: the log is best-effort, and neither the destination install nor the send time can be confirmed. Backfills can raise older counts; disconnects, restrictions and erasures can lower them. An empty set is zero only within complete eligible coverage.

Reads are limited to one concurrent read per instance, without queueing, a read-only transaction on one connection from the existing server pool, 1.5 seconds per statement, and eight workspaces per page. Limits before counting are 2,000 workspaces, 50,000 memberships globally, 5,000 memberships per workspace, 100 shared sources, 500 candidate recording targets and 5,000 eligible records per workspace for each of captured activity, Inbox activity, and confirmed sends. The global milestone rollup runs for at most 12 workspaces. A count past its limit is unavailable instead of partial. A failed or timed-out read shows the unavailable page. Zero does not imply coverage outside these definitions.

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

The workflow uses the IAM user `avazal-ci` with the managed policy `deploy-avazal-server` from `infra/server.sh`, and reads `DATABASE_URL` and `LEDGER_MIGRATOR_DATABASE_URL` from Infisical `prod` with `Infisical/secrets-action` and GitHub OIDC (the identity in the `INFISICAL_CI_IDENTITY_ID` repository variable; no stored Infisical secret). Anyone who can dispatch the workflow on `main` can therefore migrate production. A local deploy reads the same two values with the logged-in `infisical` CLI and sets `INFISICAL_MACHINE_IDENTITY_ID` from the environment or keeps the service's current value.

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
| `avazal-server-uptime` (`us-east-1`) | Route 53 checkers in 3 regions fail `https://api.avazal.com/healthz/deep` (Workspace and Ledger databases and KMS roles included) for 3 minutes |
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

App Runner runs as `AppRunnerAvazalInstanceRole`; the ledger's KMS client assumes `avazal-ledger-keys`, which the data key allows only `ledger:*` scopes. A ledger that fails to start answers 503 on its paths, fails `/healthz/deep` and leaves the Workspace up. Provision or reconcile the roles' KMS, SQS, S3 and schedule permissions and the CI deploy policy with `bash infra/server.sh` (preview with `DRY_RUN=1`); create the ledger's two database roles once with `bash infra/ledger-database.sh`. `server.sh` defaults to that role and to `SKIP_COMPUTE=1`; `SKIP_COMPUTE=0` would build the old Fargate stack (load balancer, ECS service, about $16–25 a month next to App Runner) and refuses to run unless `TASK_ROLE=avazal-server-task TASK_ROLE_SERVICE=ecs-tasks.amazonaws.com` are set too. Never set `AWS_ENDPOINT_URL*` in production; they point the SDKs at LocalStack.

## Secrets

Infisical `prod` is the only place production secrets live. The image starts through `apps/server/infisical-run.sh`, which logs in with AWS IAM auth as `AppRunnerAvazalInstanceRole` (the identity in `INFISICAL_MACHINE_IDENTITY_ID`) and runs the server under `infisical run --env=prod --recursive`, the same flags as `bun dev` with `dev`. Every folder flattens into one set of names, so a key has the same name in dev and prod:

| Infisical `prod` folder | Holds | Read by |
| --- | --- | --- |
| `/app`, `/agents`, `/context`, `/observability`, … | Workspace settings (`DATABASE_URL`, `CONTEXT_API_KEY`, `AXIOM_TOKEN`, …) | the server |
| `/ledger` | ledger settings, already named `LEDGER_<name>` (`LEDGER_DATABASE_URL`, `LEDGER_CURSOR_KEY`, …); shared ones (`BETTER_AUTH_SECRET`, `DATA_KMS_KEY_ID`) stay unprefixed | the ledger |
| `/deploy` | `LEDGER_MIGRATOR_DATABASE_URL` | the deploy only; the entrypoint drops it |
| `/aws` | the `hoplite-agent` key | agents only; the entrypoint drops `AWS_*` credentials and endpoints |

The deploy owns `BUILD_REVISION`, `DATA_KMS_KEY_ID`, `HOST`, `LEDGER_DATA_KMS_ROLE_ARN`, `NODE_ENV`, `PORT` and `WORKER_ENABLED`; a secret with one of those names does not override them. The server refuses to start if the login or fetch fails, so a broken identity fails the health check and the deploy rolls back.

To add or change a secret, set it in Infisical `prod` and redeploy, or restart the service (`aws apprunner start-deployment`) to pick it up without a new image.
