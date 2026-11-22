CREATE TABLE "ambient_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"source" text NOT NULL,
	"message_id" text NOT NULL,
	"user_id" text NOT NULL,
	"link_id" text,
	"kind" text NOT NULL,
	"value" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "ambient_feedback_source_check" CHECK ("ambient_feedback"."source" in ('chat', 'mail')),
	CONSTRAINT "ambient_feedback_kind_check" CHECK ("ambient_feedback"."kind" in ('corrected', 'undone', 'unlinked', 'notified'))
);
--> statement-breakpoint
CREATE TABLE "ambient_labels" (
	"source" text NOT NULL,
	"message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"type" text NOT NULL,
	"type_p" real NOT NULL,
	"incident_p" real,
	"asks_action_p" real,
	"label_source" text NOT NULL,
	"model" text,
	"policy_version" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ambient_labels_source_message_id_pk" PRIMARY KEY("source","message_id"),
	CONSTRAINT "ambient_labels_source_check" CHECK ("ambient_labels"."source" in ('chat', 'mail')),
	CONSTRAINT "ambient_labels_type_check" CHECK ("ambient_labels"."type" in ('bug', 'question', 'request', 'feature_request', 'other')),
	CONSTRAINT "ambient_labels_label_source_check" CHECK ("ambient_labels"."label_source" in ('rule', 'jev', 'fallback'))
);
--> statement-breakpoint
ALTER TABLE "ambient_feedback" ADD CONSTRAINT "ambient_feedback_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ambient_feedback" ADD CONSTRAINT "ambient_feedback_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ambient_labels" ADD CONSTRAINT "ambient_labels_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ambient_feedback_message_idx" ON "ambient_feedback" USING btree ("source","message_id");--> statement-breakpoint
CREATE INDEX "ambient_feedback_organization_at_idx" ON "ambient_feedback" USING btree ("organization_id","at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ambient_labels_organization_created_idx" ON "ambient_labels" USING btree ("organization_id","created_at" DESC NULLS LAST);