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
CREATE FUNCTION ledger.wipe_job_legacy_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.source_id IS NULL THEN
    SELECT min(x.source_id) INTO NEW.source_id FROM ledger.erasures x
    WHERE (x.org_id, x.scope, x.key, x.generation) = (NEW.org_id, NEW.scope, NEW.key, NEW.generation)
    HAVING count(*) = 1;
    IF NEW.source_id IS NULL THEN
      RAISE foreign_key_violation USING CONSTRAINT = 'wipe_jobs_erasure_fk';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER wipe_job_legacy_source BEFORE INSERT ON ledger.wipe_jobs
FOR EACH ROW EXECUTE FUNCTION ledger.wipe_job_legacy_source();
