ALTER TABLE "agent_runs" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "model_fallback" text;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "model" text;