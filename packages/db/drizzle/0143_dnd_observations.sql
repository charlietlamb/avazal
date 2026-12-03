SET LOCAL lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "chat_presence" ADD COLUMN "dnd_schedule_observed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_presence" ADD COLUMN "dnd_snooze_observed_at" timestamp with time zone;
