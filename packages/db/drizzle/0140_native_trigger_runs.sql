ALTER TABLE "agent_runs" ADD COLUMN "executor" text DEFAULT 'connected' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "native_input" "bytea";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "native_result" "bytea";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "native_progress" jsonb;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "native_slack" jsonb;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;