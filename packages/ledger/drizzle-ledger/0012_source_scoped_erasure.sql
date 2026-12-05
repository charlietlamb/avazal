LOCK TABLE ledger.erasures, ledger.wipe_jobs IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" ADD COLUMN "source_id" text;
--> statement-breakpoint
UPDATE ledger.wipe_jobs j SET source_id = x.source_id
FROM ledger.erasures x
WHERE (j.org_id, j.scope, j.key, j.generation) = (x.org_id, x.scope, x.key, x.generation);
--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" ALTER COLUMN "source_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" DROP CONSTRAINT "wipe_jobs_erasure_fk";
--> statement-breakpoint
ALTER TABLE "ledger"."erasures" DROP CONSTRAINT "erasures_org_id_scope_key_generation_pk";
--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" DROP CONSTRAINT "wipe_jobs_org_id_scope_key_generation_pk";
--> statement-breakpoint
ALTER TABLE "ledger"."erasures" ADD CONSTRAINT "erasures_org_id_source_id_scope_key_generation_pk"
PRIMARY KEY ("org_id","source_id","scope","key","generation");
--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" ADD CONSTRAINT "wipe_jobs_org_id_source_id_scope_key_generation_pk"
PRIMARY KEY ("org_id","source_id","scope","key","generation");
--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" ADD CONSTRAINT "wipe_jobs_erasure_fk"
FOREIGN KEY ("org_id","source_id","scope","key","generation")
REFERENCES "ledger"."erasures"("org_id","source_id","scope","key","generation");
--> statement-breakpoint
UPDATE ledger.wipe_jobs j
SET state = 'pending', done_at = NULL, lease_until = NULL, lease_token = NULL
WHERE j.scope = 'message' AND j.state = 'done'
  AND EXISTS (
    SELECT 1 FROM ledger.deliveries d
    WHERE (d.org_id, d.source_id) = (j.org_id, j.source_id)
      AND d.payload IS NOT NULL AND d.message_keys @> ARRAY[j.key]
  );
