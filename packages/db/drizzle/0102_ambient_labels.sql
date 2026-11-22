CREATE TABLE "ambient_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"message_source" text NOT NULL,
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"user_id" text NOT NULL,
	"trigger_id" text,
	"link_id" text,
	"kind" text NOT NULL,
	"value" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ambient_feedback_message_source_check" CHECK ("ambient_feedback"."message_source" in ('chat', 'mail')),
	CONSTRAINT "ambient_feedback_kind_check" CHECK ("ambient_feedback"."kind" in ('corrected', 'undone', 'unlinked', 'notified', 'not_a_match'))
);
--> statement-breakpoint
CREATE TABLE "ambient_labels" (
	"message_source" text NOT NULL,
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"thread_id" text,
	"type" text NOT NULL,
	"type_p" real NOT NULL,
	"incident_p" real,
	"asks_action_p" real,
	"source" text NOT NULL,
	"model" text,
	"policy_version" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ambient_labels_message_source_conversation_id_message_id_pk" PRIMARY KEY("message_source","conversation_id","message_id"),
	CONSTRAINT "ambient_labels_message_source_check" CHECK ("ambient_labels"."message_source" in ('chat', 'mail')),
	CONSTRAINT "ambient_labels_type_check" CHECK ("ambient_labels"."type" in ('bug', 'question', 'request', 'feature_request', 'other')),
	CONSTRAINT "ambient_labels_source_check" CHECK ("ambient_labels"."source" in ('rule', 'jev', 'fallback'))
);
--> statement-breakpoint
CREATE TABLE "trigger_matches" (
	"trigger_id" text NOT NULL,
	"message_source" text NOT NULL,
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"thread_id" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trigger_matches_trigger_id_message_source_conversation_id_message_id_pk" PRIMARY KEY("trigger_id","message_source","conversation_id","message_id"),
	CONSTRAINT "trigger_matches_message_source_check" CHECK ("trigger_matches"."message_source" in ('chat', 'mail'))
);
--> statement-breakpoint
ALTER TABLE "ambient_feedback" ADD CONSTRAINT "ambient_feedback_organization_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ambient_feedback" ADD CONSTRAINT "ambient_feedback_trigger_fk" FOREIGN KEY ("trigger_id") REFERENCES "public"."triggers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ambient_labels" ADD CONSTRAINT "ambient_labels_organization_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trigger_matches" ADD CONSTRAINT "trigger_matches_trigger_fk" FOREIGN KEY ("trigger_id") REFERENCES "public"."triggers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ambient_feedback_kind_idx" ON "ambient_feedback" USING btree ("organization_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "ambient_feedback_trigger_idx" ON "ambient_feedback" USING btree ("trigger_id");--> statement-breakpoint
CREATE INDEX "ambient_labels_created_idx" ON "ambient_labels" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "trigger_matches_created_idx" ON "trigger_matches" USING btree ("organization_id","created_at" DESC NULLS LAST);