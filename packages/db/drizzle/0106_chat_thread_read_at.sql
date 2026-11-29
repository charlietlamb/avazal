ALTER TABLE "chat_thread_states" ADD COLUMN "last_read_at" timestamp with time zone;--> statement-breakpoint
UPDATE "chat_thread_states" AS "state"
SET "last_read_at" = "message"."sent_at"
FROM "chat_messages" AS "message"
WHERE "message"."conversation_id" = "state"."conversation_id"
  AND "message"."external_id" = "state"."last_read_message_id";--> statement-breakpoint
UPDATE "chat_thread_states"
SET "last_read_at" = date_trunc('milliseconds', to_timestamp("last_read_message_id"::numeric))
WHERE "last_read_at" IS NULL
  AND "last_read_message_id" ~ '^[0-9]+\.[0-9]+$';
