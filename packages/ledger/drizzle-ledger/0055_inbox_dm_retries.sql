ALTER TABLE "ledger"."inbox_dms" ADD COLUMN "attempts" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."inbox_dms" ADD COLUMN "retry_at" timestamp with time zone;