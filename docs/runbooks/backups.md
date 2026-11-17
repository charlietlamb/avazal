# Backups and restore drills

Owner: Charlie. SOC 2 A1.2–A1.3. This is a procedure, not evidence of a successful restore. Neon PITR configuration and the first full drill remain unverified; Org: an authorized operator must execute and record them.

## Recovery coverage

| Data/dependency | Current coverage and limits |
|---|---|
| Postgres (Neon) | PITR is the intended recovery mechanism. Live plan entitlement, retention, earliest restore point and usable restore points are not verified. No scheduled full database backup is provisioned in this repo. |
| `data_keys` | Restored with Postgres; wrapped keys require the original AWS KMS master key and scope encryption context. Lost/deleted KMS material cannot be recovered from a database backup. KMS is single-region `us-east-2`. |
| S3 attachments | `infra/server.sh` blocks public access, sets SSE-S3 and expires `org/` objects after 30 days. It does not enable versioning, replication or independent backups. Live versioning is unverified. Database PITR does not restore deleted/expired objects. Objects also need the original organization data keys. |
| Pre-migration exports | `bash infra/backup-data-loss.sh` exports only tables/columns listed for pending risky migrations in `packages/db/drizzle/data-loss.json`, to `BACKUP_DIR` (default `$HOME/Documents/avazal/local-backups`). CSVs are not a full backup or automated DR system. Protect and expire these copies; no remote retention is established here. See [deploy](deploy-server.md) for the separate pre-deploy `pg_dump` requirement. |
| Queues, configuration and integrations | PITR does not restore SQS state, AWS/Infisical secrets, IAM or provider state. Reconcile using infra and provider records. Resync may recover some provider data but is not a backup guarantee. |

## Targets (proposed, Charlie to confirm)

| Measure | Proposed target | Qualification |
|---|---|---|
| Postgres RPO | ≤1 hour | Requires verified Neon restore-point availability; measure actual lost committed time, not branch creation time. |
| Service RTO | ≤4 hours from declaration to validated service | Includes restoring database, keys and health verification; not promised until exercised. |
| Attachment RPO/RTO | Not established | No verified object backup; recovery may be impossible after deletion/expiry. Org: decide backup coverage and deletion-compatible retention before promising a target. |

## Verify retention before relying on PITR

1. Sign in to the Neon console with approved access; select the production project and source branch. Record project/branch ids, region, plan, configured restore-history/PITR window and earliest/latest selectable restore timestamps in UTC. Capture settings evidence without connection strings.
2. In project restore-history settings confirm the effective window is **14 days or less**, per the remediation decision. It must also cover the chosen drill point; a window of zero or no selectable historical point is not usable PITR. If unavailable or too long, record a gap and have Charlie approve/configure a supported window before claiming coverage. Save the setting and verify it again in the restore interface; do not change production data.
3. Record the result below, including operator and evidence. Repeat after plan/project changes and quarterly with the drill. Do not infer retention from a plan's advertised maximum.
4. Inventory manual branches, exports and local dumps as well: reducing PITR does not expire those copies. Set their expiry and access restrictions with Charlie. A pre-deletion backup contains live wrapped keys and can resurrect crypto-shredded data when KMS is available; see [crypto-shredding limits](encryption-keys.md#destroying-a-scope-crypto-shredding). Never restore deleted tenant data to production without legal sign-off; reconcile deletions after the restore point before any cutover.
5. Check actual attachment settings with `aws s3api get-bucket-versioning --bucket <bucket>` and `aws s3api get-bucket-lifecycle-configuration --bucket <bucket> --region us-east-2`; record output securely. Empty versioning status is not version protection. No S3 restore drill is claimed by the Postgres drill below.

| Date | Project/source branch | PITR window | Earliest/latest point (UTC) | Operator | Evidence/gaps |
|---|---|---|---|---|---|

## Full restore drill (quarterly)

Use a named isolated Neon branch, never production. Restored data is production-sensitive. Obtain Charlie's approval, a restricted operator environment and an expiry before starting. Use the Neon console's branch-at-point-in-time flow (labels vary by console version); do not reset or restore over the source branch. If the account cannot create a historical branch, stop and record a failed prerequisite.

1. Start the recovery timer; record source project/branch, source application SHA/schema migration, operator and UTC start. Select a historical timestamp within the verified window, record it and the latest known committed-data timestamp from before the simulated incident. Prefer a known pre-existing test marker/record whose creation time is independently recorded; do not write a drill marker into production without approval. Retain an approved baseline of key-table counts at that point where available; current production counts alone are not an exact PITR baseline.
2. Create a new branch from the production source at that timestamp, named for the drill/date. Record its id, parent, requested and actual restore point and when it becomes connectable. Retrieve its **direct** connection string through a secret-safe environment mechanism. Independently confirm its hostname and branch id are not production. Do not print the URL in logs.
3. On that branch only, check restored schema history: `psql "$DRILL_DATABASE_URL" -X -c 'select * from drizzle.__drizzle_migrations order by created_at desc limit 5;'`. Compare to the repo's migration journal at the source SHA. Run the matching application revision first; if testing recovery to a newer revision, apply migrations only to this branch with `DATABASE_URL="$DRILL_DATABASE_URL" bun run db:migrate` and record before/after history and exit code. Do not use the production deploy script for a drill. A missing history table, mismatch or failed migration is a drill failure to investigate, not permission to migrate production.
4. Count critical rows, before and after any migration, without exporting contents:

   ```sh
   psql "$DRILL_DATABASE_URL" -X -c 'select count(*) as organizations from organization; select count(*) as workspaces from chat_workspaces; select count(*) as chat_messages from chat_messages; select count(*) as mail_messages from mail_messages; select count(*) as data_keys from data_keys;'
   ```

   Compare with the approved baseline/known marker and explain discrepancies. Zero counts or an empty restored branch do not prove recovery unless the source was demonstrably empty. Record inaccessible/missing tables as failures.
5. Execute the [key drill](encryption-keys.md#restore-drill-quarterly) with `DATABASE_URL` pointing only at the branch, `DATA_KMS_KEY_ID` set to the production key ARN/alias, `AWS_REGION=us-east-2` and approved AWS credentials allowed to decrypt the original scope keys. Remove all `AWS_ENDPOINT_URL*` overrides; never use LocalStack for this drill. The script reads process environment, not the server start script's `.env` files:

   ```sh
   DATABASE_URL="$DRILL_DATABASE_URL" DATA_KMS_KEY_ID="$DRILL_KMS_KEY_ID" AWS_REGION=us-east-2 bun run --cwd apps/server keys:restore-drill
   ```

   Use a read-only branch database user for this step. Keep the per-table report, totals and exit status in the key drill log/evidence; link it from this drill, do not duplicate counts. Any nonzero exit/failure is a failed drill. Destroyed scopes count separately, not as decrypt failures; verify expected destroyed scopes remain destroyed. Sampling (up to 20 rows per sealed table per scope) is not a full integrity scan and does not open S3 objects. A zero-scope/zero-open report requires explanation, not an automatic pass.
6. Boot a one-off server from the intended recovery revision against the branch, bound to loopback in an isolated environment. **Prerequisite: block outbound access to providers, production queues, S3 and other production services; allow only the drill database and required KMS calls.** Do not copy all production secrets. Use the server's required config names with isolated test credentials/resources, never production queue/bucket URLs. `WORKER_ENABLED=false` disables main workers/schedules and `DOCUMENT_WORKER_ENABLED=false` disables document loops, but the agent run watcher still starts and may write/call providers; these flags alone are not isolation. Use a branch read-only database role for this health-only boot, so background mutation cannot claim restored jobs. Record background permission errors separately; they are expected under this restriction, not proof of normal application recovery.

   With approved isolated configuration already loaded, run from the repo root:

   ```sh
   DATABASE_URL="$DRILL_DATABASE_URL" DATA_KMS_KEY_ID="$DRILL_KMS_KEY_ID" AWS_REGION=us-east-2 HOST=127.0.0.1 PORT=3103 WORKER_ENABLED=false DOCUMENT_WORKER_ENABLED=false bun apps/server/src/server.ts
   ```

   In another shell: `curl -fsS http://127.0.0.1:3103/healthz/deep`. Save the response and revision (set `BUILD_REVISION` to the tested SHA in the isolated config), requiring `ok: true` and the intended revision. The endpoint checks database `select 1` and a KMS generate/unwrap round trip, not all integrations or restored contents; the KMS role needs those calls for `org:healthz`. If startup/isolation/config cannot be established safely, stop and record the drill incomplete. Never expose the restored server publicly or reconnect providers as a workaround.
7. Stop the server. Stop the timer after counts, key drill and health have passed. RPO achieved is the gap between the simulated loss time/latest committed timestamp and the actual recovered commit/marker; record unknown if it cannot be measured. Compare total elapsed time to proposed RTO and report gaps; branch provisioning time alone is not RTO. A drill missing evidence, with migration/decrypt/health errors, or outside targets needs owned corrective actions and a rerun, not a success entry.
8. Delete only the drill branch through Neon, verifying its id against the recorded id first; confirm deletion and revoke temporary credentials. Remove secret-bearing local config and any temporary exports under the approved retention policy; keep redacted evidence. Record cleanup even on failure. Do not delete the source branch, KMS key, or production S3 objects.

Production recovery is a separate incident-lead decision: preserve the damaged state, approve the restore point/data loss, account for deletions and external side effects since that point, fence writers, validate in isolation, then plan a controlled cutover and rollback. A drill never changes production connection strings.

## Full drill log

No full restore drill has been recorded. Store evidence in restricted storage; include outcome, revision, row-count comparison, health output, cleanup confirmation and corrective actions there.

| Date | Restore point (UTC) | Branch | RPO achieved | Time to restore | Keys-drill failures | Operator | Outcome/evidence |
|---|---|---|---|---|---|---|---|
