ALTER TABLE "work_item" ADD COLUMN "todo_progress_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "work_item" ADD COLUMN "todo_progress" text;--> statement-breakpoint
ALTER TABLE "work_item" ADD COLUMN "todo_progress_source_at" timestamp with time zone;