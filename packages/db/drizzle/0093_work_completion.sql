CREATE TABLE "work_completion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"work_item_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"field_id" text NOT NULL,
	"version" integer NOT NULL,
	"cause_key" text NOT NULL,
	"origin" text NOT NULL,
	"desired" boolean NOT NULL,
	"rule_revision" integer,
	"link_revision" integer,
	"pull_number" integer,
	"state" text NOT NULL,
	"changed" boolean DEFAULT false NOT NULL,
	"fence" integer DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone,
	"due_at" timestamp with time zone,
	CONSTRAINT "work_completion_version_unique" UNIQUE("work_item_id","version"),
	CONSTRAINT "work_completion_cause_unique" UNIQUE("work_item_id","cause_key")
);
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "automatic_work_completion" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "work_item" ADD COLUMN "merge_baseline" jsonb;--> statement-breakpoint
ALTER TABLE "work_item" ADD COLUMN "completion_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "work_completion" ADD CONSTRAINT "work_completion_item_tenant_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_completion_due_idx" ON "work_completion" USING btree ("due_at");