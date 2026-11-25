CREATE TABLE "agent_asks" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"run_id" text NOT NULL,
	"question" "bytea" NOT NULL,
	"action" "bytea",
	"action_hash" text,
	"status" text NOT NULL,
	"answer" "bytea",
	"used_at" timestamp with time zone,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_asks_status_check" CHECK ("agent_asks"."status" in ('pending', 'approved', 'edited', 'dismissed', 'replied', 'expired'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" DROP CONSTRAINT "agent_runs_state_check";--> statement-breakpoint
ALTER TABLE "agent_asks" ADD CONSTRAINT "agent_asks_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_asks_status_idx" ON "agent_asks" USING btree ("organization_id","status","expires_at");--> statement-breakpoint
CREATE INDEX "agent_asks_run_idx" ON "agent_asks" USING btree ("run_id");--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_state_check" CHECK ("agent_runs"."state" in ('queued', 'working', 'needs_input', 'review', 'done', 'failed', 'cancelled', 'undone'));