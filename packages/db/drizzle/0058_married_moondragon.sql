ALTER TABLE "chat_accounts" ADD COLUMN "import_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_sync_states" ADD COLUMN "backfill_claimed_by" text;