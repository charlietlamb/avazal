ALTER TABLE "ledger"."fires" ADD COLUMN "destination" text DEFAULT 'me' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "fires_destination_idx" ON "ledger"."fires" USING btree ("org_id","trigger_id","work_id","cause","destination");--> statement-breakpoint
DROP INDEX "ledger"."fires_cause_idx";
