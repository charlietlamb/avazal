ALTER TABLE "chat_conversations" ADD COLUMN "import_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ADD COLUMN "import_mode" text DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ADD CONSTRAINT "chat_workspaces_import_mode_check" CHECK ("chat_workspaces"."import_mode" in ('all', 'selected'));