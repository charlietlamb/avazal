TRUNCATE TABLE "chat_workspaces", "chat_preferences" CASCADE;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "fields" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "attachments" DROP DEFAULT;--> statement-breakpoint
DROP INDEX "chat_members_email_idx";--> statement-breakpoint
DROP INDEX "chat_members_display_name_idx";--> statement-breakpoint
DROP INDEX "chat_messages_search_idx";--> statement-breakpoint
ALTER TABLE "chat_conversations" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_conversations" ALTER COLUMN "topic" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_conversations" ALTER COLUMN "purpose" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_conversations" ALTER COLUMN "properties" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_drafts" ALTER COLUMN "content" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_files" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_files" ALTER COLUMN "title" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_files" ALTER COLUMN "url_private" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_files" ALTER COLUMN "thumb_url" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "display_name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "title" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "email" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "avatar_url" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "pronouns" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "fields" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "app_profile" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "system" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "content" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "attachments" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_orgs" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_orgs" ALTER COLUMN "domain" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_orgs" ALTER COLUMN "icon_url" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_preferences" ALTER COLUMN "preferences" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_usergroups" ALTER COLUMN "handle" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_usergroups" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_usergroups" ALTER COLUMN "description" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ALTER COLUMN "domain" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ALTER COLUMN "icon_url" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_files" ADD COLUMN "search_terms" integer[] DEFAULT '{}'::int4[] NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ADD COLUMN "email_lookup" "bytea";--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "system_kind" text;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "search_terms" integer[] DEFAULT '{}'::int4[] NOT NULL;--> statement-breakpoint
CREATE INDEX "chat_files_search_terms_idx" ON "chat_files" USING gin ("search_terms");--> statement-breakpoint
CREATE INDEX "chat_members_email_lookup_idx" ON "chat_members" USING btree ("workspace_id","email_lookup");--> statement-breakpoint
CREATE INDEX "chat_messages_search_terms_idx" ON "chat_messages" USING gin ("search_terms");--> statement-breakpoint
CREATE INDEX "chat_messages_huddle_idx" ON "chat_messages" USING btree ("workspace_id","sent_at" DESC NULLS LAST) WHERE "chat_messages"."system_kind" = 'huddle';--> statement-breakpoint
ALTER TABLE "chat_messages" DROP COLUMN "search";--> statement-breakpoint
ALTER TABLE "chat_messages" DROP COLUMN "plain_text";