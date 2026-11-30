CREATE TABLE "access_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text,
	"user_id" text NOT NULL,
	"email" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"referrer_user_id" text,
	"source_object_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "access_requests_organization_user_key" UNIQUE NULLS NOT DISTINCT("organization_id","user_id"),
	CONSTRAINT "access_requests_status_check" CHECK ("access_requests"."status" in ('pending', 'approved'))
);
--> statement-breakpoint
CREATE TABLE "chat_tracking" (
	"organization_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"state" text NOT NULL,
	"owner_member_id" text,
	"requester_member_id" text,
	"source" text NOT NULL,
	"nudge_at" timestamp with time zone,
	"run_id" text,
	"work_item_id" text,
	"linear_issue_id" text,
	"pull_request_url" text,
	"pull_request_number" integer,
	"repo" text,
	"draft_id" text,
	"shipped_at" timestamp with time zone,
	"told_at" timestamp with time zone,
	"told_message_id" text,
	"opened_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_tracking_organization_id_conversation_id_message_id_pk" PRIMARY KEY("organization_id","conversation_id","message_id"),
	CONSTRAINT "chat_tracking_state_check" CHECK ("chat_tracking"."state" in ('open', 'claimed', 'done')),
	CONSTRAINT "chat_tracking_source_check" CHECK ("chat_tracking"."source" in ('reaction', 'avazal', 'rule', 'channel'))
);
--> statement-breakpoint
ALTER TABLE "triggers" DROP CONSTRAINT "triggers_paused_reason_check";--> statement-breakpoint
ALTER TABLE "ambient_feedback" DROP CONSTRAINT "ambient_feedback_kind_check";--> statement-breakpoint
ALTER TABLE "chat_drafts" DROP CONSTRAINT "chat_drafts_source_check";--> statement-breakpoint
ALTER TABLE "chat_later" DROP CONSTRAINT "chat_later_source_check";--> statement-breakpoint
ALTER TABLE "triggers" ALTER COLUMN "when" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "preapproved" jsonb;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "places" jsonb;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "reads" jsonb;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "kind" text DEFAULT 'message' NOT NULL;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "schedule" jsonb;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "next_run_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "agent_kind" text;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "routes" jsonb DEFAULT '[{"_tag":"Thread","mode":"draft"}]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ambient_labels" ADD COLUMN "answers" jsonb;--> statement-breakpoint
ALTER TABLE "ambient_labels" ADD COLUMN "text_hmac" "bytea";--> statement-breakpoint
ALTER TABLE "chat_accounts" ADD COLUMN "home_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_referrer_user_id_user_id_fk" FOREIGN KEY ("referrer_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_tracking" ADD CONSTRAINT "chat_tracking_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_tracking" ADD CONSTRAINT "chat_tracking_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_requests_status_idx" ON "access_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "chat_tracking_conversation_idx" ON "chat_tracking" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "chat_tracking_owner_idx" ON "chat_tracking" USING btree ("organization_id","owner_member_id","state");--> statement-breakpoint
CREATE INDEX "chat_tracking_run_idx" ON "chat_tracking" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "triggers_due_idx" ON "triggers" USING btree ("next_run_at") WHERE "triggers"."enabled" and "triggers"."kind" = 'schedule';--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_kind_check" CHECK ("triggers"."kind" in ('message', 'schedule'));--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_agent_kind_check" CHECK ("triggers"."agent_kind" in ('avazal', 'connected'));--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_paused_reason_check" CHECK ("triggers"."paused_reason" in ('daily_limit', 'key_broken', 'no_credits'));--> statement-breakpoint
ALTER TABLE "ambient_feedback" ADD CONSTRAINT "ambient_feedback_kind_check" CHECK ("ambient_feedback"."kind" in ('corrected', 'undone', 'unlinked', 'notified', 'not_a_match', 'not_mine', 'not_ask'));--> statement-breakpoint
ALTER TABLE "chat_drafts" ADD CONSTRAINT "chat_drafts_source_check" CHECK ("chat_drafts"."source" in ('avazal', 'slack', 'assistant'));--> statement-breakpoint
ALTER TABLE "chat_later" ADD CONSTRAINT "chat_later_source_check" CHECK ("chat_later"."source" in ('avazal', 'slack', 'assistant'));