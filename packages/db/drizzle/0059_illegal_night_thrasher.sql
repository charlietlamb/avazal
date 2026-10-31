UPDATE "chat_workspaces" SET "history_days" = 36500 WHERE "history_days" IS NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ALTER COLUMN "history_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_sync_states" ADD COLUMN "live_since" timestamp with time zone;