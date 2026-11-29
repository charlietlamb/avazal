CREATE TABLE "access_events" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"actor_user_id" text,
	"actor_agent_id" text,
	"action" text NOT NULL,
	"object_id" text NOT NULL,
	"grant_id" text,
	"metadata" jsonb,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "access_events_action_check" CHECK ("access_events"."action" in ('granted', 'revoked', 'viewed'))
);
--> statement-breakpoint
CREATE TABLE "access_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"mail_thread_id" text,
	"contact_id" text,
	"calendar_event_id" text,
	"grantee_user_id" text,
	"grantee_conversation_id" text,
	"object_id" text GENERATED ALWAYS AS (coalesce(mail_thread_id, contact_id, calendar_event_id)) STORED NOT NULL,
	"grantee_key" text GENERATED ALWAYS AS (coalesce(grantee_user_id, grantee_conversation_id, '')) STORED NOT NULL,
	"level" text NOT NULL,
	"granted_by" text,
	"card_workspace_id" text,
	"card_channel_id" text,
	"card_ts" text,
	"created_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "access_grants_one_object" CHECK (num_nonnulls("access_grants"."mail_thread_id", "access_grants"."contact_id", "access_grants"."calendar_event_id") = 1),
	CONSTRAINT "access_grants_one_grantee" CHECK (num_nonnulls("access_grants"."grantee_user_id", "access_grants"."grantee_conversation_id") <= 1),
	CONSTRAINT "access_grants_level_check" CHECK ("access_grants"."level" in ('view', 'reply', 'manage'))
);
--> statement-breakpoint
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_grantee_user_id_user_id_fk" FOREIGN KEY ("grantee_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_granted_by_user_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_thread_fk" FOREIGN KEY ("mail_thread_id","organization_id") REFERENCES "public"."mail_threads"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_contact_fk" FOREIGN KEY ("contact_id","organization_id") REFERENCES "public"."contacts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_event_fk" FOREIGN KEY ("calendar_event_id","organization_id") REFERENCES "public"."calendar_events"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_conversation_fk" FOREIGN KEY ("grantee_conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_events_object_idx" ON "access_events" USING btree ("organization_id","object_id","at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "access_events_at_idx" ON "access_events" USING btree ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "access_grants_live_idx" ON "access_grants" USING btree ("object_id","grantee_key") WHERE "access_grants"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "access_grants_user_idx" ON "access_grants" USING btree ("grantee_user_id") WHERE "access_grants"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "access_grants_conversation_idx" ON "access_grants" USING btree ("grantee_conversation_id") WHERE "access_grants"."revoked_at" is null;