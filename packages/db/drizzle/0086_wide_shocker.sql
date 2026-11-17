ALTER TABLE "user" ADD COLUMN "deletion_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "data_keys" ADD COLUMN "purged_at" timestamp with time zone;