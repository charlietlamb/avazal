ALTER TABLE "agent_credentials" DROP CONSTRAINT "agent_credentials_harness_check";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP CONSTRAINT "agent_runs_harness_check";--> statement-breakpoint
ALTER TABLE "agent_credentials" ADD CONSTRAINT "agent_credentials_harness_check" CHECK ("agent_credentials"."harness" in ('capy', 'cursor', 'devin', 'claude', 'codex', 'fake'));--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_harness_check" CHECK ("agent_runs"."harness" in ('capy', 'cursor', 'devin', 'claude', 'codex', 'fake'));