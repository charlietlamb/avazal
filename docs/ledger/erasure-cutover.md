# App Runner cutover for source-scoped Slack erasure

Use a maintenance window on `avazal-server` in `us-east-2`. It serves both the
Workspace API and Ledger, so both APIs will be unavailable. A rolling deploy
can run both revisions at once. The old workers identify wipe jobs without the
source ID; old writers can also miss the new generation fence and use the
legacy Slack key scope. Do not use the ordinary rolling deploy for this
migration until the service has been quiesced.

1. **Prepare.** Confirm the release gates with the coordinator and deploy
   owner. Suspend automatic server deployments and don't dispatch another
   deploy during the window. Save the current App Runner source configuration and pin
   the release image, and confirm the database recovery point. Prepare a
   single-purpose ECR maintenance image listening on port 3003 with a health response (200 at
   `/healthz`) and 503 for every other request. It must run no app
   code, connect to no database and start no workers. Test that image and the
   switch to and from it outside production first.
2. **Stop the old revision.** Use App Runner `update-service` on the existing
   service ARN. Copy `Service.SourceConfiguration` from `describe-service`
   and set `ImageRepository.ImageIdentifier` to the maintenance image,
   `ImageRepository.ImageConfiguration.StartCommand` to its explicit command,
   and `AutoDeploymentsEnabled` to false; keep the ECR access role, port, health
   check, networking and custom domains unchanged. Wait for that operation ID
   to report `SUCCEEDED` in `list-operations`. Verify `/healthz` returns 200
   and `/healthz/deep` returns the maintenance 503 on both domains. Stop any
   separately launched Ledger writers and workers (including backfill, wipe,
   reproject and manual jobs) and confirm no old app processes or active Ledger
   transactions remain, including through the pooler. If the deploy owner
   cannot establish that old writers have stopped, the migration must not run.
   An ingress block or `WORKER_ENABLED=false` alone does not stop Ledger.
3. **Migrate, then deploy.** From the approved release checkout, run
   `bun run --cwd packages/ledger db:migrate` with `DATABASE_URL` set only for
   that command to the Ledger migrator URL (SSM
   `/avazal/ledger-migrator/DATABASE_URL`, without logging it). Verify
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
   both domains. Confirm queued deliveries and wipes resume. Migration 0012
   requeues completed message wipes where a delivery from the same source
   still carries the erased message key; confirm those wipes drain as well.
   The maintenance
   image must not acknowledge webhooks: let providers retry, record the outage
   window, then reconcile missed deliveries from provider history or sender
   retries before re-enabling deploys. Slack channel history can recover
   currently visible messages, not transient edits or deletes; investigate
   those gaps separately.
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
