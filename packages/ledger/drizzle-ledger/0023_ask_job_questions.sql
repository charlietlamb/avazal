ALTER TABLE "ledger"."ask_jobs" ADD COLUMN "questions" text[];--> statement-breakpoint
ALTER TABLE "ledger"."ask_jobs" ADD COLUMN "subject_ask_id" text;--> statement-breakpoint
ALTER TABLE "ledger"."ask_jobs" ADD COLUMN "subject_event_id" text;