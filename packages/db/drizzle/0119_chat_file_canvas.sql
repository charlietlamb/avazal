ALTER TABLE "chat_files" ADD COLUMN "canvas_html" "bytea";--> statement-breakpoint
ALTER TABLE "chat_files" ADD COLUMN "canvas_edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_files" ADD COLUMN "canvas_edited_by" text;--> statement-breakpoint
ALTER TABLE "chat_files" ADD COLUMN "canvas_synced_at" timestamp with time zone;