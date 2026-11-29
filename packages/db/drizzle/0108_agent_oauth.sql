CREATE TABLE "agent_oauth_states" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"client_id" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"shared" boolean NOT NULL,
	"verifier" "bytea" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_oauth_states_provider_check" CHECK ("agent_oauth_states"."provider" in ('anthropic', 'openai', 'cursor', 'devin', 'capy', 'hoplite', 'fake'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" DROP CONSTRAINT "agent_runs_harness_check";--> statement-breakpoint
ALTER TABLE "agent_connections" DROP CONSTRAINT "agent_connections_provider_check";--> statement-breakpoint
ALTER TABLE "agent_connections" ADD COLUMN "scopes" text[];--> statement-breakpoint
ALTER TABLE "agent_connections" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agent_oauth_states" ADD CONSTRAINT "agent_oauth_states_member_fk" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_oauth_states_expires_idx" ON "agent_oauth_states" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_harness_check" CHECK ("agent_runs"."harness" in ('capy', 'cursor', 'devin', 'claude', 'codex', 'hoplite', 'fake'));--> statement-breakpoint
ALTER TABLE "agent_connections" ADD CONSTRAINT "agent_connections_provider_check" CHECK ("agent_connections"."provider" in ('anthropic', 'openai', 'cursor', 'devin', 'capy', 'hoplite', 'fake'));