# App Runner cutover for source-scoped Slack erasure

Use a maintenance window on `avazal-server` in `us-east-2`. It serves both the
Workspace API and Ledger, so both APIs will be unavailable. A rolling deploy
can run both revisions at once. The old workers identify wipe jobs without the
source ID; old writers can also miss the new generation fence and use the
legacy Slack key scope. Do not use the ordinary rolling deploy for this
migration until the service has been quiesced.

1. **Prepare and freeze deploys.** Confirm the release gates with the
   coordinator and name one deploy owner to run the cutover from an approved
   environment with AWS access, Bun, jq and psql. Disable the GitHub server
   deploy workflow (`gh workflow disable deploy-server.yml`), verify
   `SERVER_DEPLOY_ENABLED` is not `true`, and confirm no deploy runs or App
   Runner updates are queued or running. Notify other operators and freeze
   manual deploys except for the cutover owner. Before starting, agree on
   controls that prevent pre-0012 images from being deployed after the window:
   use only a controlled deploy path that keeps the checkout and image
   revision matched. The server deploy script and workflow from #1333 onward
   reject a checkout with fewer journal entries than the database, even with
   `SKIP_MIGRATE=1` ("the database is ahead of the image"). They check the
   checkout's journal, not the contents of a separately tagged image. Older
   checkouts and direct App Runner updates bypass the guard. Keep ordinary
   deploys frozen until normal deploy operators cannot use those bypasses or
   supply mismatched image revisions.
   Save the App Runner source configuration, pin and prebuild the release
   image from a commit containing both 0012 and the #1333 guard, and confirm
   the recovery point. Install release dependencies with
   `bun install --frozen-lockfile` and verify there are no pending Workspace
   migrations; otherwise plan those separately before this cutover. Prepare
   and rehearse a maintenance image on port 3003 that returns 200 at
   `/healthz` and 503 everywhere else. It must ignore the existing injected
   secrets, run no app code, connect to no database and start no workers.
2. **Stop the old revision.** Use App Runner `update-service` on the existing
   service ARN. Copy `Service.SourceConfiguration` from `describe-service`
   and set `ImageRepository.ImageIdentifier` to the maintenance image,
   `ImageRepository.ImageConfiguration.StartCommand` to its explicit command,
   and `AutoDeploymentsEnabled` to false; keep the ECR access role, port, health
   check, networking and custom domains unchanged. Wait for that operation ID
   to report `SUCCEEDED` in `list-operations`. Verify `/healthz` returns 200
   and `/healthz/deep` returns the maintenance 503 on both domains. Verify
   the standalone `avazal-ledger` App Runner service is paused or absent;
   do not resume it after 0012 commits. Stop any separately launched Ledger
   writers and workers (including backfill, wipe, reproject and manual jobs).
   If the `avazal-server` ECS service exists, verify it has zero desired,
   pending and running tasks and that no standalone ECS tasks remain.
   Confirm no old app processes or database sessions remain, including via
   the pooler. If the deploy owner cannot establish that old writers have
   stopped, the migration must not run.
   An ingress block or `WORKER_ENABLED=false` alone does not stop Ledger.
3. **Migrate, then deploy.** From the approved release checkout, run
   `bun run --cwd packages/ledger db:migrate` with `DATABASE_URL` set only for
   that command to the Ledger migrator URL (SSM
   `/avazal/ledger-migrator/DATABASE_URL`, without logging it). Confirm it
   points directly to Postgres, not to the application pooler. Verify
   `drizzle.__ledger_migrations` contains a row whose `created_at` matches
   the 0012 journal entry’s `when` and whose `hash` matches the SHA-256 of
   `0012_source_scoped_erasure.sql` before deploying. It is
   intentionally not listed in `breaking.json`, so normal deployment refuses
   to apply it while upgrading an existing Ledger database. Then run
   `ROLLBACK_ON_FAILURE=0 SKIP_BUILD=1 REVISION=<release-commit-sha> bash infra/deploy-server.sh`
   from that same commit with the matching ECR tag prebuilt. The script
   re-projects links and restores the app start command from that commit's
   Dockerfile. Do not use an arbitrary image tag or `SKIP_MIGRATE=1`. Wait
   for the update and verify `/healthz/deep` reports the release revision on
   both domains. Confirm queued deliveries and wipes resume and monitor any
   scheduled-job backlog. Migration 0012
   requeues completed message wipes where a delivery from the same source
   still carries the erased message key; confirm those wipes drain as well.
   The maintenance image must not acknowledge webhooks. Record the outage
   window and reconcile missed deliveries before re-enabling deploys.
   [Redeliver failed GitHub webhooks](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)
   manually; GitHub does not retry them automatically. Keep the window short:
   [Slack's default retry window](https://docs.slack.dev/apis/events-api/#retries)
   is only about five minutes and sustained failures can disable subscriptions.
   Verify subscriptions are still enabled; use delayed events if configured
   and backfill visible Slack history. History cannot recover transient edits
   or deletes; investigate those gaps separately.
4. **Rollback.** If 0012 did not commit, the deploy owner may restore the
   saved pre-cutover source configuration after verifying the journal. If 0012
   committed, stay on (or switch back to) the maintenance image and roll
   forward with a compatible release. Do not run the pre-0012 binary or
   reverse the keys or schema in place: new rows can collide under the old
   identity, and erased keys cannot be restored safely. App Runner's own
   fallback for the cutover deploy must be the maintenance image, not the
   pre-0012 app.

[Pausing App Runner](https://docs.aws.amazon.com/apprunner/latest/dg/manage-pause.html)
is not a substitute for the maintenance revision: resuming starts the
previously deployed image before you can update it.
