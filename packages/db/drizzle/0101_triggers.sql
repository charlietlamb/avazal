CREATE TABLE "triggers" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"scope" text NOT NULL,
	"name" "bytea" NOT NULL,
	"when" "bytea" NOT NULL,
	"prompt" "bytea" NOT NULL,
	"credential_id" text,
	"target_id" text,
	"enabled" boolean NOT NULL,
	"enabled_at" timestamp with time zone,
	"paused_reason" text,
	"paused_until" timestamp with time zone,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "triggers_scope_check" CHECK ("triggers"."scope" in ('team', 'personal')),
	CONSTRAINT "triggers_paused_reason_check" CHECK ("triggers"."paused_reason" in ('daily_limit', 'key_broken'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "trigger_id" text;--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_member_fk" FOREIGN KEY ("organization_id","owner_user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_credential_fk" FOREIGN KEY ("credential_id") REFERENCES "public"."agent_credentials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "triggers_enabled_idx" ON "triggers" USING btree ("organization_id","enabled");--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_trigger_fk" FOREIGN KEY ("trigger_id") REFERENCES "public"."triggers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_runs_trigger_idx" ON "agent_runs" USING btree ("organization_id","trigger_id","created_at");