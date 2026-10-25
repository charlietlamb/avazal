CREATE TABLE "chat_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"auth_account_id" text,
	"member_external_id" text NOT NULL,
	"scope" text,
	"status" text NOT NULL,
	"permission_requested_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_accounts_id_org_key" UNIQUE("id","organization_id"),
	CONSTRAINT "chat_accounts_status_check" CHECK ("chat_accounts"."status" in ('active', 'reauth', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "chat_conversations" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"external_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"topic" text,
	"purpose" text,
	"dm_member_external_id" text,
	"shared" text DEFAULT 'none' NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"is_read_only" boolean DEFAULT false NOT NULL,
	"properties" jsonb NOT NULL,
	"created_by" text,
	"remote_created_at" timestamp with time zone,
	"latest_message_at" timestamp with time zone,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_conversations_id_org_key" UNIQUE("id","organization_id"),
	CONSTRAINT "chat_conversations_kind_check" CHECK ("chat_conversations"."kind" in ('channel', 'private', 'dm', 'group', 'self')),
	CONSTRAINT "chat_conversations_shared_check" CHECK ("chat_conversations"."shared" in ('none', 'external', 'pending'))
);
--> statement-breakpoint
CREATE TABLE "chat_conversation_members" (
	"conversation_id" text NOT NULL,
	"member_external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	CONSTRAINT "chat_conversation_members_conversation_id_member_external_id_pk" PRIMARY KEY("conversation_id","member_external_id")
);
--> statement-breakpoint
CREATE TABLE "chat_deliveries" (
	"provider" text NOT NULL,
	"delivery_id" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_deliveries_provider_delivery_id_pk" PRIMARY KEY("provider","delivery_id")
);
--> statement-breakpoint
CREATE TABLE "chat_emoji" (
	"workspace_id" text NOT NULL,
	"name" text NOT NULL,
	"organization_id" text NOT NULL,
	"url" text,
	"alias_for" text,
	CONSTRAINT "chat_emoji_workspace_id_name_pk" PRIMARY KEY("workspace_id","name")
);
--> statement-breakpoint
CREATE TABLE "chat_events" (
	"workspace_id" text NOT NULL,
	"seq" bigint NOT NULL,
	"organization_id" text NOT NULL,
	"conversation_id" text,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_events_workspace_id_seq_pk" PRIMARY KEY("workspace_id","seq")
);
--> statement-breakpoint
CREATE TABLE "chat_files" (
	"workspace_id" text NOT NULL,
	"external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"title" text,
	"mime_type" text,
	"file_type" text,
	"mode" text NOT NULL,
	"size" integer,
	"url_private" text,
	"thumb_url" text,
	"width" integer,
	"height" integer,
	"access" text DEFAULT 'ok' NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "chat_files_workspace_id_external_id_pk" PRIMARY KEY("workspace_id","external_id"),
	CONSTRAINT "chat_files_mode_check" CHECK ("chat_files"."mode" in ('hosted', 'snippet', 'canvas', 'list', 'remote', 'huddle_notes')),
	CONSTRAINT "chat_files_access_check" CHECK ("chat_files"."access" in ('ok', 'check'))
);
--> statement-breakpoint
CREATE TABLE "chat_members" (
	"workspace_id" text NOT NULL,
	"external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"org_external_id" text,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"display_name" text,
	"title" text,
	"email" text,
	"avatar_url" text,
	"time_zone" text,
	"pronouns" text,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" jsonb,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"is_guest" boolean DEFAULT false NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_members_workspace_id_external_id_pk" PRIMARY KEY("workspace_id","external_id"),
	CONSTRAINT "chat_members_kind_check" CHECK ("chat_members"."kind" in ('person', 'bot', 'app', 'system'))
);
--> statement-breakpoint
CREATE TABLE "chat_memberships" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"last_read_message_id" text,
	"last_read_at" timestamp with time zone,
	"muted" boolean DEFAULT false NOT NULL,
	"closed" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "chat_memberships_account_id_conversation_id_pk" PRIMARY KEY("account_id","conversation_id")
);
--> statement-breakpoint
CREATE TABLE "chat_mentions" (
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"target" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_mentions_conversation_id_message_id_target_pk" PRIMARY KEY("conversation_id","message_id","target")
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"conversation_id" text NOT NULL,
	"external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"author_external_id" text,
	"app_external_id" text,
	"app_profile" jsonb,
	"kind" text NOT NULL,
	"system" jsonb,
	"content" jsonb NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"plain_text" text DEFAULT '' NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', coalesce(plain_text, ''))) STORED,
	"thread_root_id" text,
	"is_broadcast" boolean DEFAULT false NOT NULL,
	"is_locked" boolean DEFAULT false NOT NULL,
	"reply_count" integer DEFAULT 0 NOT NULL,
	"reply_member_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"latest_reply_at" timestamp with time zone,
	"restricted" text,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_messages_conversation_id_external_id_pk" PRIMARY KEY("conversation_id","external_id"),
	CONSTRAINT "chat_messages_key_org_key" UNIQUE("conversation_id","external_id","organization_id"),
	CONSTRAINT "chat_messages_kind_check" CHECK ("chat_messages"."kind" in ('message', 'me', 'system', 'app')),
	CONSTRAINT "chat_messages_restricted_check" CHECK ("chat_messages"."restricted" in ('plan', 'ekm'))
);
--> statement-breakpoint
CREATE TABLE "chat_message_files" (
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"file_external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "chat_message_files_conversation_id_message_id_file_external_id_pk" PRIMARY KEY("conversation_id","message_id","file_external_id")
);
--> statement-breakpoint
CREATE TABLE "chat_orgs" (
	"workspace_id" text NOT NULL,
	"external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"domain" text,
	"icon_url" text,
	"is_home" boolean DEFAULT false NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_orgs_workspace_id_external_id_pk" PRIMARY KEY("workspace_id","external_id")
);
--> statement-breakpoint
CREATE TABLE "chat_presence" (
	"workspace_id" text NOT NULL,
	"member_external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"avazal_seen_at" timestamp with time zone,
	"provider_state" text,
	"provider_checked_at" timestamp with time zone,
	"in_call" boolean DEFAULT false NOT NULL,
	"dnd_until" timestamp with time zone,
	"watch_until" timestamp with time zone,
	CONSTRAINT "chat_presence_workspace_id_member_external_id_pk" PRIMARY KEY("workspace_id","member_external_id"),
	CONSTRAINT "chat_presence_provider_state_check" CHECK ("chat_presence"."provider_state" in ('active', 'away', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "chat_rate_budgets" (
	"provider" text NOT NULL,
	"workspace_external_id" text NOT NULL,
	"bucket" text NOT NULL,
	"next_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_rate_budgets_provider_workspace_external_id_bucket_pk" PRIMARY KEY("provider","workspace_external_id","bucket")
);
--> statement-breakpoint
CREATE TABLE "chat_reactions" (
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"emoji" text NOT NULL,
	"member_external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"message_author_external_id" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_reactions_conversation_id_message_id_emoji_member_external_id_pk" PRIMARY KEY("conversation_id","message_id","emoji","member_external_id")
);
--> statement-breakpoint
CREATE TABLE "chat_sync_states" (
	"workspace_id" text NOT NULL,
	"resource" text NOT NULL,
	"organization_id" text NOT NULL,
	"cursor" jsonb,
	"backfill_page_token" text,
	"backfill_completed_at" timestamp with time zone,
	"backfill_progress_at" timestamp with time zone,
	"watch_expires_at" timestamp with time zone,
	"last_event_seq" bigint DEFAULT 0 NOT NULL,
	"last_synced_at" timestamp with time zone,
	"token_failures" integer DEFAULT 0 NOT NULL,
	"token_failing_since" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_sync_states_workspace_id_resource_pk" PRIMARY KEY("workspace_id","resource")
);
--> statement-breakpoint
CREATE TABLE "chat_thread_states" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"root_message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"following" boolean DEFAULT false NOT NULL,
	"last_read_message_id" text,
	"source" text NOT NULL,
	CONSTRAINT "chat_thread_states_account_id_conversation_id_root_message_id_pk" PRIMARY KEY("account_id","conversation_id","root_message_id"),
	CONSTRAINT "chat_thread_states_source_check" CHECK ("chat_thread_states"."source" in ('provider', 'avazal'))
);
--> statement-breakpoint
CREATE TABLE "chat_usergroups" (
	"workspace_id" text NOT NULL,
	"external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"handle" text NOT NULL,
	"name" text NOT NULL,
	"member_external_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_usergroups_workspace_id_external_id_pk" PRIMARY KEY("workspace_id","external_id")
);
--> statement-breakpoint
CREATE TABLE "chat_workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"enterprise_external_id" text,
	"name" text NOT NULL,
	"domain" text,
	"icon_url" text,
	"plan" text,
	"status" text NOT NULL,
	"status_reason" text,
	"retention_days" integer,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_workspaces_id_org_key" UNIQUE("id","organization_id"),
	CONSTRAINT "chat_workspaces_provider_check" CHECK ("chat_workspaces"."provider" in ('slack', 'teams', 'sandbox')),
	CONSTRAINT "chat_workspaces_plan_check" CHECK ("chat_workspaces"."plan" in ('free', 'paid')),
	CONSTRAINT "chat_workspaces_status_check" CHECK ("chat_workspaces"."status" in ('connecting', 'live', 'disconnected'))
);
--> statement-breakpoint
ALTER TABLE "chat_accounts" ADD CONSTRAINT "chat_accounts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_accounts" ADD CONSTRAINT "chat_accounts_auth_account_id_account_id_fk" FOREIGN KEY ("auth_account_id") REFERENCES "public"."account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_accounts" ADD CONSTRAINT "chat_accounts_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD CONSTRAINT "chat_conversations_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_conversation_members" ADD CONSTRAINT "chat_conversation_members_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_emoji" ADD CONSTRAINT "chat_emoji_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_events" ADD CONSTRAINT "chat_events_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_files" ADD CONSTRAINT "chat_files_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_members" ADD CONSTRAINT "chat_members_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_memberships" ADD CONSTRAINT "chat_memberships_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_memberships" ADD CONSTRAINT "chat_memberships_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_mentions" ADD CONSTRAINT "chat_mentions_message_fk" FOREIGN KEY ("conversation_id","message_id","organization_id") REFERENCES "public"."chat_messages"("conversation_id","external_id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_files" ADD CONSTRAINT "chat_message_files_message_fk" FOREIGN KEY ("conversation_id","message_id","organization_id") REFERENCES "public"."chat_messages"("conversation_id","external_id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_orgs" ADD CONSTRAINT "chat_orgs_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_presence" ADD CONSTRAINT "chat_presence_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reactions" ADD CONSTRAINT "chat_reactions_message_fk" FOREIGN KEY ("conversation_id","message_id","organization_id") REFERENCES "public"."chat_messages"("conversation_id","external_id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sync_states" ADD CONSTRAINT "chat_sync_states_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_thread_states" ADD CONSTRAINT "chat_thread_states_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_thread_states" ADD CONSTRAINT "chat_thread_states_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_usergroups" ADD CONSTRAINT "chat_usergroups_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_workspaces" ADD CONSTRAINT "chat_workspaces_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chat_accounts_workspace_user_idx" ON "chat_accounts" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chat_accounts_auth_account_idx" ON "chat_accounts" USING btree ("auth_account_id");--> statement-breakpoint
CREATE INDEX "chat_accounts_workspace_member_idx" ON "chat_accounts" USING btree ("workspace_id","member_external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chat_conversations_workspace_external_idx" ON "chat_conversations" USING btree ("workspace_id","external_id");--> statement-breakpoint
CREATE INDEX "chat_conversations_workspace_latest_idx" ON "chat_conversations" USING btree ("workspace_id","latest_message_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "chat_deliveries_received_idx" ON "chat_deliveries" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "chat_members_email_idx" ON "chat_members" USING btree ("workspace_id",lower("email"));--> statement-breakpoint
CREATE INDEX "chat_members_display_name_idx" ON "chat_members" USING btree ("workspace_id",lower("display_name"));--> statement-breakpoint
CREATE INDEX "chat_memberships_conversation_idx" ON "chat_memberships" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_mentions_target_idx" ON "chat_mentions" USING btree ("workspace_id","target","sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "chat_messages_conversation_sent_idx" ON "chat_messages" USING btree ("conversation_id","sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "chat_messages_thread_idx" ON "chat_messages" USING btree ("conversation_id","thread_root_id","sent_at") WHERE "chat_messages"."thread_root_id" is not null;--> statement-breakpoint
CREATE INDEX "chat_messages_author_idx" ON "chat_messages" USING btree ("workspace_id","author_external_id","sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "chat_messages_search_idx" ON "chat_messages" USING gin ("search");--> statement-breakpoint
CREATE INDEX "chat_presence_watch_idx" ON "chat_presence" USING btree ("workspace_id","watch_until");--> statement-breakpoint
CREATE INDEX "chat_reactions_author_idx" ON "chat_reactions" USING btree ("workspace_id","message_author_external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chat_workspaces_org_provider_external_idx" ON "chat_workspaces" USING btree ("organization_id","provider","external_id");--> statement-breakpoint
CREATE INDEX "chat_workspaces_provider_external_idx" ON "chat_workspaces" USING btree ("provider","external_id");