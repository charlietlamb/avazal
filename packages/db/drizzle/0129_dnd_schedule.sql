ALTER TABLE "chat_presence" ADD COLUMN "dnd_schedule_start" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_presence" ADD COLUMN "dnd_schedule_end" timestamp with time zone;