ALTER TABLE "ledger"."link_jobs" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ledger"."link_jobs" ADD COLUMN "finished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ledger"."link_jobs" ADD COLUMN "error" text;