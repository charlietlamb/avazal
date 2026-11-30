CREATE TABLE "trigger_skips" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"trigger_id" text NOT NULL,
	"reason" text NOT NULL,
	"fired" jsonb NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "trigger_skips_reason_check" CHECK ("trigger_skips"."reason" in ('no_owner', 'not_admin', 'unreadable', 'feature_off', 'key_broken', 'daily_limit', 'agent_rejected', 'overlap'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "trigger_cause" text;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "outcome" "bytea";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "deliveries" jsonb;--> statement-breakpoint
ALTER TABLE "trigger_skips" ADD CONSTRAINT "trigger_skips_trigger_fk" FOREIGN KEY ("trigger_id") REFERENCES "public"."triggers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trigger_skips_trigger_idx" ON "trigger_skips" USING btree ("organization_id","trigger_id","at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_trigger_cause_check" CHECK ("agent_runs"."trigger_cause" in ('message', 'schedule', 'manual', 'retry'));