CREATE TABLE "agent_credentials" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"harness" text NOT NULL,
	"label" text NOT NULL,
	"principal" text NOT NULL,
	"hint" text NOT NULL,
	"shared" boolean NOT NULL,
	"status" text NOT NULL,
	"secret" "bytea" NOT NULL,
	"targets" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_credentials_harness_check" CHECK ("agent_credentials"."harness" in ('capy', 'devin', 'claude', 'fake')),
	CONSTRAINT "agent_credentials_status_check" CHECK ("agent_credentials"."status" in ('ok', 'broken'))
);
--> statement-breakpoint
CREATE TABLE "agent_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"requester_user_id" text NOT NULL,
	"credential_id" text,
	"harness" text NOT NULL,
	"title" "bytea" NOT NULL,
	"target" jsonb,
	"state" text NOT NULL,
	"external_id" text,
	"external_url" text,
	"source" "bytea" NOT NULL,
	"bound" boolean NOT NULL,
	"reply" jsonb,
	"cursor" text,
	"last_seq" integer DEFAULT 0 NOT NULL,
	"watch" boolean DEFAULT true NOT NULL,
	"lease_owner" text,
	"lease_until" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_runs_harness_check" CHECK ("agent_runs"."harness" in ('capy', 'devin', 'claude', 'fake')),
	CONSTRAINT "agent_runs_state_check" CHECK ("agent_runs"."state" in ('queued', 'working', 'needs_input', 'review', 'done', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "agent_run_events" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"run_id" text NOT NULL,
	"seq" integer NOT NULL,
	"key" text,
	"at" timestamp with time zone NOT NULL,
	"event" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_credentials" ADD CONSTRAINT "agent_credentials_member_fk" FOREIGN KEY ("organization_id","owner_user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_member_fk" FOREIGN KEY ("organization_id","requester_user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_credential_fk" FOREIGN KEY ("credential_id") REFERENCES "public"."agent_credentials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_events" ADD CONSTRAINT "agent_run_events_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_credentials_org_idx" ON "agent_credentials" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "agent_runs_requester_idx" ON "agent_runs" USING btree ("organization_id","requester_user_id","updated_at");--> statement-breakpoint
CREATE INDEX "agent_runs_watch_idx" ON "agent_runs" USING btree ("lease_until") WHERE "agent_runs"."watch";--> statement-breakpoint
CREATE UNIQUE INDEX "agent_run_events_seq_key" ON "agent_run_events" USING btree ("run_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_run_events_dedupe_key" ON "agent_run_events" USING btree ("run_id","key");