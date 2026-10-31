ALTER TABLE "calendar_events" ADD COLUMN "description" "bytea";--> statement-breakpoint
UPDATE "google_sync_states" SET "cursor" = NULL WHERE "resource" LIKE 'calendar:%';
