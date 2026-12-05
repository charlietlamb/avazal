# App Runner cutover for source-scoped Slack erasure

Use a maintenance window on `avazal-server` in `us-east-2`. It serves both the
Workspace API and Ledger, so both APIs will be unavailable. A rolling deploy
can run both revisions at once. The old workers identify wipe jobs without the
source ID; old writers can also miss the new generation fence and use the
legacy Slack key scope. Do not use the ordinary rolling deploy for this
migration until the service has been quiesced.

1. **Prepare.** Confirm the release gates with the coordinator and deploy
   owner. Suspend automatic server deployments and don't dispatch another
   deploy during the window. Record the current image and start command, pin
   the release image, and confirm the database recovery point. Prepare a
   maintenance image listening on port 3003 with a health response (200 at
   `/healthz`) and 503 for every other request. It must run no app
   code, connect to no database and start no workers. Test that image and the
   switch to and from it outside production first.
2. **Stop the old revision.** On `avazal-server`, update the ECR image to the
   maintenance image with its explicit start command so the existing App
   Runner override cannot start the old app. Preserve the service and domain
   configuration. Wait for the update operation to succeed and confirm both
   API domains serve maintenance responses. Confirm the old app instances and
   any separate writers or workers are stopped and their database sessions
   have drained before proceeding. An ingress block or `WORKER_ENABLED=false`
   alone does not stop Ledger. Do not acknowledge webhooks while unavailable;
   allow provider retries and plan to reconcile deliveries that exhaust them.
3. **Migrate, then deploy.** From the approved release checkout, run
   `ROLLBACK_ON_FAILURE=0 bash infra/deploy-server.sh` (add
   `SKIP_BUILD=1 REVISION=<release-tag>` if prebuilt). The script runs Ledger
   migrations with the Ledger migrator before updating the App Runner image
   and restores the application start command from the Dockerfile. Wait for
   the update and verify `/healthz/deep` reports the release revision on both
   domains. Confirm queued deliveries and wipes resume, reconcile missed
   deliveries, then re-enable normal deploys.
4. **Rollback.** If 0012 did not commit, the deploy owner may restore the
   previous image and start command after verifying the journal. If 0012
   committed, stay on (or switch back to) the maintenance image and roll
   forward with a compatible release. Do not run the pre-0012 binary or
   reverse the keys or schema in place: new rows can collide under the old
   identity, and erased keys cannot be restored safely. App Runner's own
   fallback for the cutover deploy must be the maintenance image, not the
   pre-0012 app.

[Pausing App Runner](https://docs.aws.amazon.com/apprunner/latest/dg/manage-pause.html)
is not a substitute for the maintenance revision: resuming starts the
previously deployed image before you can update it.
