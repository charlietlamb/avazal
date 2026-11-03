CREATE TABLE "member_settings" (
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"ai_drafts_enabled" boolean DEFAULT false NOT NULL,
	"ai_instructions" "bytea",
	"ai_labels_seeded_at" timestamp with time zone,
	"chat_preferences" "bytea",
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "member_settings_organization_id_user_id_pk" PRIMARY KEY("organization_id","user_id")
);--> statement-breakpoint
ALTER TABLE "chat_operation" RENAME TO "chat_operations";--> statement-breakpoint
ALTER TABLE "calendar_events" RENAME COLUMN "updated" TO "remote_updated_at";--> statement-breakpoint
ALTER TABLE "calendar_holds" RENAME COLUMN "calendar_id" TO "google_calendar_id";--> statement-breakpoint
ALTER TABLE "calendar_calendars" ADD COLUMN "watch_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "calendar_calendars" ADD COLUMN "sync_token" text;--> statement-breakpoint
ALTER TABLE "calendar_calendars" ADD COLUMN "sync_window_start" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "calendar_calendars" ADD COLUMN "sync_window_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_accounts" ADD COLUMN "search_seeded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "live_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "backfill_page_token" text;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "backfill_progress_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "backfill_completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "backfill_claimed_by" text;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "search_progress_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD COLUMN "search_completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ADD COLUMN "event_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "event_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "token_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "token_failing_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD COLUMN "in_inbox" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD COLUMN "has_unread" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD COLUMN "message_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD COLUMN "latest_message_id" text;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD COLUMN "latest_inbound_message_id" text;--> statement-breakpoint
ALTER TABLE "chat_drafts" DROP CONSTRAINT "chat_drafts_account_id_conversation_id_thread_root_id_pk";--> statement-breakpoint
ALTER TABLE "chat_drafts" ALTER COLUMN "thread_root_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "chat_drafts" ALTER COLUMN "thread_root_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "generated_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "access_token_expires_at" SET DATA TYPE timestamp with time zone USING "access_token_expires_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "refresh_token_expires_at" SET DATA TYPE timestamp with time zone USING "refresh_token_expires_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone USING "updated_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "expires_at" SET DATA TYPE timestamp with time zone USING "expires_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "member" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "expires_at" SET DATA TYPE timestamp with time zone USING "expires_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone USING "updated_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone USING "updated_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "expires_at" SET DATA TYPE timestamp with time zone USING "expires_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone USING "updated_at" AT TIME ZONE 'UTC';--> statement-breakpoint
UPDATE "calendar_calendars" c SET "sync_token" = s."cursor"->>'syncToken', "sync_window_start" = (s."cursor"->>'windowStart')::timestamptz, "sync_window_end" = (s."cursor"->>'windowEnd')::timestamptz, "watch_expires_at" = s."watch_expires_at" FROM "google_sync_states" s WHERE s."account_id" = c."account_id" AND s."resource" = 'calendar:' || c."google_id" AND (s."cursor" IS NULL OR (s."cursor" ? 'syncToken' AND s."cursor" ? 'windowStart' AND s."cursor" ? 'windowEnd'));--> statement-breakpoint
DELETE FROM "google_sync_states" WHERE "resource" LIKE 'calendar:%';--> statement-breakpoint
UPDATE "calendar_events" e SET "hold_id" = NULL WHERE "hold_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "calendar_holds" h WHERE h."id" = e."hold_id");--> statement-breakpoint
DELETE FROM "contact_interactions" i WHERE NOT EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = i."organization_id");--> statement-breakpoint
DELETE FROM "document_bindings" b WHERE NOT EXISTS (SELECT 1 FROM "chat_workspaces" w WHERE w."id" = b."workspace_id" AND w."organization_id" = b."organization_id");--> statement-breakpoint
UPDATE "document_bindings" b SET "conversation_id" = NULL WHERE "conversation_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "chat_conversations" c WHERE c."id" = b."conversation_id");--> statement-breakpoint
INSERT INTO "member_settings" ("organization_id", "user_id", "ai_drafts_enabled", "ai_labels_seeded_at", "created_at", "updated_at") SELECT s."organization_id", s."user_id", s."drafts_enabled", s."labels_seeded_at", s."created_at", s."updated_at" FROM "ai_settings" s JOIN "member" m ON m."organization_id" = s."organization_id" AND m."user_id" = s."user_id";--> statement-breakpoint
DELETE FROM "chat_task_views" v WHERE NOT EXISTS (SELECT 1 FROM "member" m WHERE m."organization_id" = v."organization_id" AND m."user_id" = v."user_id");--> statement-breakpoint
UPDATE "mail_accounts" a SET "event_seq" = s."last_event_seq", "token_failures" = s."token_failures", "token_failing_since" = s."token_failing_since" FROM "google_sync_states" s WHERE s."account_id" = a."id" AND s."resource" = 'gmail';--> statement-breakpoint
UPDATE "mail_threads" t SET "in_inbox" = EXISTS (SELECT 1 FROM "mail_messages" m WHERE m."thread_id" = t."id" AND 'INBOX' = ANY(m."provider_labels")), "has_unread" = EXISTS (SELECT 1 FROM "mail_messages" m WHERE m."thread_id" = t."id" AND 'UNREAD' = ANY(m."provider_labels")), "message_count" = (SELECT count(*) FROM "mail_messages" m WHERE m."thread_id" = t."id" AND NOT ('DRAFT' = ANY(m."provider_labels"))), "latest_message_id" = (SELECT m."id" FROM "mail_messages" m WHERE m."thread_id" = t."id" AND NOT ('DRAFT' = ANY(m."provider_labels")) ORDER BY m."delivery_report", m."auto_submitted", m."internal_date" DESC, m."id" DESC LIMIT 1), "latest_inbound_message_id" = (SELECT m."id" FROM "mail_messages" m WHERE m."thread_id" = t."id" AND NOT (m."provider_labels" && ARRAY['SENT','DRAFT']) AND NOT m."delivery_report" ORDER BY m."internal_date" DESC, m."id" DESC LIMIT 1);--> statement-breakpoint
UPDATE "chat_workspaces" w SET "event_seq" = s."last_event_seq" FROM "chat_sync_states" s WHERE s."workspace_id" = w."id" AND s."resource" = 'workspace';--> statement-breakpoint
UPDATE "chat_conversations" c SET "live_since" = s."live_since", "backfill_page_token" = s."backfill_page_token", "backfill_progress_at" = s."backfill_progress_at", "backfill_completed_at" = s."backfill_completed_at", "backfill_claimed_by" = (SELECT a."id" FROM "chat_accounts" a WHERE a."id" = s."backfill_claimed_by") FROM "chat_sync_states" s WHERE s."workspace_id" = c."workspace_id" AND s."resource" = 'conversation:' || c."id";--> statement-breakpoint
UPDATE "chat_conversations" c SET "search_progress_at" = s."backfill_progress_at", "search_completed_at" = s."backfill_completed_at" FROM "chat_sync_states" s WHERE s."workspace_id" = c."workspace_id" AND s."resource" = 'search:conversation:' || c."id";--> statement-breakpoint
UPDATE "chat_accounts" a SET "search_seeded_at" = s."backfill_completed_at" FROM "chat_sync_states" s WHERE s."workspace_id" = a."workspace_id" AND s."resource" = 'search:account:' || a."id";--> statement-breakpoint
UPDATE "chat_drafts" SET "thread_root_id" = NULL WHERE "thread_root_id" = '';--> statement-breakpoint
DELETE FROM "chat_operations";--> statement-breakpoint
ALTER TABLE "chat_mentions" DROP CONSTRAINT "chat_mentions_message_fk";--> statement-breakpoint
ALTER TABLE "chat_message_files" DROP CONSTRAINT "chat_message_files_message_fk";--> statement-breakpoint
ALTER TABLE "chat_reactions" DROP CONSTRAINT "chat_reactions_message_fk";--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_key_org_key";--> statement-breakpoint
ALTER TABLE "chat_task_views" DROP CONSTRAINT "chat_task_views_user_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "chat_operations" DROP CONSTRAINT "chat_operation_account_fk";--> statement-breakpoint
ALTER TABLE "chat_operations" DROP CONSTRAINT "chat_operation_account_id_operation_id_pk";--> statement-breakpoint
DROP INDEX "chat_members_email_lookup_idx";--> statement-breakpoint
DROP INDEX "mail_classifications_thread_idx";--> statement-breakpoint
DROP INDEX "mail_messages_thread_idx";--> statement-breakpoint
DROP INDEX "member_organization_id_idx";--> statement-breakpoint
DROP INDEX "chat_operation_account_created_idx";--> statement-breakpoint
DROP INDEX "chat_operation_created_idx";--> statement-breakpoint
ALTER TABLE "ai_settings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "chat_preferences" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "chat_sync_states" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "mail_labels" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "mail_message_labels" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "ai_settings" CASCADE;--> statement-breakpoint
DROP TABLE "chat_preferences" CASCADE;--> statement-breakpoint
DROP TABLE "chat_sync_states" CASCADE;--> statement-breakpoint
DROP TABLE "mail_labels" CASCADE;--> statement-breakpoint
DROP TABLE "mail_message_labels" CASCADE;--> statement-breakpoint
ALTER TABLE "chat_operations" ADD CONSTRAINT "chat_operations_account_id_operation_id_pk" PRIMARY KEY("account_id","operation_id");--> statement-breakpoint
ALTER TABLE "member_settings" ADD CONSTRAINT "member_settings_member_fk" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_hold_id_calendar_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."calendar_holds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD CONSTRAINT "chat_conversations_backfill_claimed_by_chat_accounts_id_fk" FOREIGN KEY ("backfill_claimed_by") REFERENCES "public"."chat_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_mentions" ADD CONSTRAINT "chat_mentions_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_mentions" ADD CONSTRAINT "chat_mentions_message_fk" FOREIGN KEY ("conversation_id","message_id") REFERENCES "public"."chat_messages"("conversation_id","external_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_files" ADD CONSTRAINT "chat_message_files_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_files" ADD CONSTRAINT "chat_message_files_message_fk" FOREIGN KEY ("conversation_id","message_id") REFERENCES "public"."chat_messages"("conversation_id","external_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reactions" ADD CONSTRAINT "chat_reactions_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reactions" ADD CONSTRAINT "chat_reactions_message_fk" FOREIGN KEY ("conversation_id","message_id") REFERENCES "public"."chat_messages"("conversation_id","external_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_task_views" ADD CONSTRAINT "chat_task_views_member_fk" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_interactions" ADD CONSTRAINT "contact_interactions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_bindings" ADD CONSTRAINT "document_bindings_conversation_id_chat_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."chat_conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_bindings" ADD CONSTRAINT "document_bindings_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_bindings" ADD CONSTRAINT "document_bindings_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_drafts" ADD CONSTRAINT "document_drafts_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_revisions" ADD CONSTRAINT "document_revisions_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_sync_operations" ADD CONSTRAINT "document_sync_operations_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD CONSTRAINT "mail_threads_latest_message_id_mail_messages_id_fk" FOREIGN KEY ("latest_message_id") REFERENCES "public"."mail_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_threads" ADD CONSTRAINT "mail_threads_latest_inbound_message_id_mail_messages_id_fk" FOREIGN KEY ("latest_inbound_message_id") REFERENCES "public"."mail_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_operations" ADD CONSTRAINT "chat_operations_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_events_account_all_day_idx" ON "calendar_events" USING btree ("account_id","start_date") WHERE "calendar_events"."time_kind" = 'AllDay';--> statement-breakpoint
CREATE INDEX "calendar_events_hold_idx" ON "calendar_events" USING btree ("hold_id");--> statement-breakpoint
CREATE INDEX "calendar_holds_account_idx" ON "calendar_holds" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "chat_activity_done_conversation_idx" ON "chat_activity_done" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_conversations_backfill_claimed_by_idx" ON "chat_conversations" USING btree ("backfill_claimed_by") WHERE "chat_conversations"."backfill_claimed_by" is not null;--> statement-breakpoint
CREATE INDEX "chat_drafts_conversation_idx" ON "chat_drafts" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_events_created_idx" ON "chat_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "chat_later_conversation_idx" ON "chat_later" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_scheduled_metadata_conversation_idx" ON "chat_scheduled_metadata" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_sidebar_section_items_conversation_idx" ON "chat_sidebar_section_items" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_thread_states_conversation_idx" ON "chat_thread_states" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "mail_compose_drafts_account_idx" ON "mail_compose_drafts" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "mail_compose_drafts_outbox_idx" ON "mail_compose_drafts" USING btree ("outbox_id");--> statement-breakpoint
CREATE INDEX "document_bindings_workspace_idx" ON "document_bindings" USING btree ("workspace_id","remote_object_id");--> statement-breakpoint
CREATE INDEX "document_bindings_conversation_idx" ON "document_bindings" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "mail_delivery_failures_outbox_idx" ON "mail_delivery_failures" USING btree ("outbox_id");--> statement-breakpoint
CREATE INDEX "mail_drafts_message_idx" ON "mail_drafts" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "mail_drafts_outbox_idx" ON "mail_drafts" USING btree ("outbox_id");--> statement-breakpoint
CREATE INDEX "mail_events_created_idx" ON "mail_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "mail_messages_thread_date_idx" ON "mail_messages" USING btree ("thread_id","internal_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "mail_messages_ready_sweep_idx" ON "mail_messages" USING btree ("internal_date" DESC NULLS LAST) WHERE NOT "mail_messages"."needs_body";--> statement-breakpoint
CREATE INDEX "mail_outbox_account_idx" ON "mail_outbox" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "mail_threads_inbox_idx" ON "mail_threads" USING btree ("account_id","last_message_at" DESC NULLS LAST) WHERE "mail_threads"."in_inbox";--> statement-breakpoint
CREATE INDEX "chat_operations_account_created_idx" ON "chat_operations" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_operations_created_idx" ON "chat_operations" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "chat_members" DROP COLUMN "email_lookup";--> statement-breakpoint
ALTER TABLE "chat_memberships" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "chat_memberships" DROP COLUMN "joined_at";--> statement-breakpoint
ALTER TABLE "chat_sidebar_imports" DROP COLUMN "slack_updated_at";--> statement-breakpoint
ALTER TABLE "chat_workspaces" DROP COLUMN "enterprise_external_id";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "first_seen_at";--> statement-breakpoint
ALTER TABLE "document_bindings" DROP COLUMN "connection_id";--> statement-breakpoint
ALTER TABLE "document_revisions" DROP COLUMN "object_key";--> statement-breakpoint
ALTER TABLE "google_sync_states" DROP COLUMN "last_event_seq";--> statement-breakpoint
ALTER TABLE "google_sync_states" DROP COLUMN "last_synced_at";--> statement-breakpoint
ALTER TABLE "google_sync_states" DROP COLUMN "token_failures";--> statement-breakpoint
ALTER TABLE "google_sync_states" DROP COLUMN "token_failing_since";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "account_id";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "thread_id";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "classified_at";--> statement-breakpoint
ALTER TABLE "mail_drafts" DROP COLUMN "input_tokens";--> statement-breakpoint
ALTER TABLE "mail_drafts" DROP COLUMN "output_tokens";--> statement-breakpoint
ALTER TABLE "mail_message_bodies" DROP COLUMN "fetched_at";--> statement-breakpoint
ALTER TABLE "smart_label_assignments" DROP COLUMN "assigned_at";--> statement-breakpoint
ALTER TABLE "chat_drafts" ADD CONSTRAINT "chat_drafts_key" UNIQUE NULLS NOT DISTINCT("account_id","conversation_id","thread_root_id");--> statement-breakpoint
ALTER TABLE "calendar_calendars" ADD CONSTRAINT "calendar_calendars_sync_cursor_check" CHECK (num_nonnulls("calendar_calendars"."sync_token", "calendar_calendars"."sync_window_start", "calendar_calendars"."sync_window_end") in (0, 3));--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_time_check" CHECK (("calendar_events"."time_kind" = 'Timed' and "calendar_events"."starts_at" is not null and "calendar_events"."ends_at" is not null and "calendar_events"."start_date" is null and "calendar_events"."end_date" is null) or ("calendar_events"."time_kind" = 'AllDay' and "calendar_events"."start_date" is not null and "calendar_events"."end_date" is not null and "calendar_events"."starts_at" is null and "calendar_events"."ends_at" is null));--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_kind_check" CHECK ("calendar_events"."kind" in ('default', 'focusTime', 'outOfOffice', 'workingLocation', 'avazalHold'));--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_availability_check" CHECK ("calendar_events"."availability" in ('busy', 'free'));--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_status_check" CHECK ("calendar_events"."status" in ('confirmed', 'tentative'));--> statement-breakpoint
ALTER TABLE "calendar_holds" ADD CONSTRAINT "calendar_holds_state_check" CHECK ("calendar_holds"."state" in ('Requested', 'Held', 'Failed', 'Confirmed', 'Released', 'Expired'));--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_strength_check" CHECK ("contacts"."strength" in ('strong', 'good', 'weak', 'none'));--> statement-breakpoint
ALTER TABLE "contact_interactions" ADD CONSTRAINT "contact_interactions_kind_check" CHECK ("contact_interactions"."kind" in ('EmailSent', 'EmailReceived', 'Replied', 'Met'));--> statement-breakpoint
ALTER TABLE "document_sync_operations" ADD CONSTRAINT "document_operations_body_write" CHECK ("document_sync_operations"."body_write" in ('append-only', 'replace-document'));--> statement-breakpoint
ALTER TABLE "google_sync_states" ADD CONSTRAINT "google_sync_states_resource_check" CHECK ("google_sync_states"."resource" in ('gmail', 'people:otherContacts', 'people:connections'));--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD CONSTRAINT "mail_accounts_status_check" CHECK ("mail_accounts"."status" in ('Connecting', 'Backfilling', 'Live', 'Degraded', 'ReauthRequired', 'Disconnected'));--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD CONSTRAINT "mail_accounts_provider_check" CHECK ("mail_accounts"."provider" in ('gmail', 'sandbox'));--> statement-breakpoint
ALTER TABLE "mail_classifications" ADD CONSTRAINT "mail_classifications_tab_check" CHECK ("mail_classifications"."tab" in ('needs_reply', 'updates', 'other'));--> statement-breakpoint
ALTER TABLE "mail_classifications" ADD CONSTRAINT "mail_classifications_source_check" CHECK ("mail_classifications"."source" in ('override', 'rule', 'jev', 'fallback'));--> statement-breakpoint
ALTER TABLE "mail_drafts" ADD CONSTRAINT "mail_drafts_status_tag_check" CHECK ("mail_drafts"."status_tag" in ('Ready', 'Stale', 'Sent', 'Discarded', 'Superseded', 'Failed'));--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD CONSTRAINT "mail_outbox_status_check" CHECK ("mail_outbox"."status" in ('scheduled', 'sending', 'sent', 'failed', 'cancelled'));--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD CONSTRAINT "mail_outbox_source_check" CHECK ("mail_outbox"."source" in ('compose', 'draft'));--> statement-breakpoint
ALTER TABLE "scheduling_preferences" ADD CONSTRAINT "scheduling_preferences_holds_check" CHECK ("scheduling_preferences"."holds" in ('free', 'busy'));--> statement-breakpoint
ALTER TABLE "smart_label_overrides" ADD CONSTRAINT "smart_label_overrides_mode_check" CHECK ("smart_label_overrides"."mode" in ('always', 'never'));--> statement-breakpoint
DROP EXTENSION IF EXISTS "pg_trgm";
