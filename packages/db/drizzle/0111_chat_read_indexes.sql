SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE INDEX "chat_messages_conversation_sent_external_idx" ON "chat_messages" USING btree ("conversation_id","sent_at" DESC NULLS FIRST,"external_id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "chat_reactions_author_created_idx" ON "chat_reactions" USING btree ("workspace_id","message_author_external_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
DROP INDEX "chat_messages_conversation_sent_idx";--> statement-breakpoint
DROP INDEX "chat_reactions_author_idx";--> statement-breakpoint
DROP INDEX "chat_conversations_backfill_claimed_by_idx";
