ALTER TABLE "chat_messages" ADD COLUMN "is_pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ADD COLUMN "own_app_id" text;