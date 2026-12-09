ALTER TABLE "ledger"."inbox_marks" ADD COLUMN "kept_seq" bigint;--> statement-breakpoint
ALTER TABLE "ledger"."inbox_marks" ADD COLUMN "kept_event_at" timestamp with time zone;