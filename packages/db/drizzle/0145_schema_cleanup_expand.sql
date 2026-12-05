CREATE TABLE "connect_intent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"account_id" text,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "connect_intent_provider_check" CHECK ("connect_intent"."provider" in ('github', 'linear'))
);
--> statement-breakpoint
DROP INDEX "linear_delivery_pending_idx";--> statement-breakpoint
DROP INDEX "mail_messages_from_lookup_idx";--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "created_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "document_sync_operations" ALTER COLUMN "created_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "github_installation" ALTER COLUMN "github_owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "github_installation" ALTER COLUMN "bound_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "linear_connection" ALTER COLUMN "connected_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "linear_delivery" ALTER COLUMN "linear_organization_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "linear_delivery" ALTER COLUMN "type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "linear_delivery" ALTER COLUMN "action" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "linear_delivery" ALTER COLUMN "received_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "created_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "model" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "created_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "updated_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "from_lookup" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "scheduling_preferences" ALTER COLUMN "created_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "scheduling_preferences" ALTER COLUMN "updated_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "todo_field" ALTER COLUMN "updated_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "todo_field_value" ALTER COLUMN "updated_by_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "todo_field_value" ALTER COLUMN "updated_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "work_development" ALTER COLUMN "linked_by_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "sync_cursor" jsonb;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "backfill_page_token" text;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "backfill_completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "backfill_progress_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "watch_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "connect_intent" ADD CONSTRAINT "connect_intent_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connect_intent" ADD CONSTRAINT "connect_intent_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connect_intent" ADD CONSTRAINT "connect_intent_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
UPDATE "mail_accounts" SET "sync_cursor" = s."cursor", "backfill_page_token" = s."backfill_page_token", "backfill_completed_at" = s."backfill_completed_at", "backfill_progress_at" = s."backfill_progress_at", "watch_expires_at" = s."watch_expires_at" FROM "google_sync_states" s WHERE s."account_id" = "mail_accounts"."id" AND s."resource" = 'gmail';