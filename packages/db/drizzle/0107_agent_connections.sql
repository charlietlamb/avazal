ALTER TABLE "agent_credentials" RENAME TO "agent_connections";--> statement-breakpoint
ALTER TABLE "agent_connections" RENAME CONSTRAINT "agent_credentials_pkey" TO "agent_connections_pkey";--> statement-breakpoint
ALTER TABLE "agent_connections" RENAME CONSTRAINT "agent_credentials_status_check" TO "agent_connections_status_check";--> statement-breakpoint
ALTER TABLE "agent_connections" RENAME CONSTRAINT "agent_credentials_member_fk" TO "agent_connections_member_fk";--> statement-breakpoint
ALTER INDEX "agent_credentials_org_idx" RENAME TO "agent_connections_org_idx";--> statement-breakpoint
ALTER TABLE "agent_connections" DROP CONSTRAINT "agent_credentials_harness_check";--> statement-breakpoint
ALTER TABLE "agent_connections" RENAME COLUMN "harness" TO "provider";--> statement-breakpoint
UPDATE "agent_connections" SET "provider" = CASE "provider" WHEN 'claude' THEN 'anthropic' WHEN 'codex' THEN 'openai' ELSE "provider" END;--> statement-breakpoint
ALTER TABLE "agent_connections" ADD CONSTRAINT "agent_connections_provider_check" CHECK ("agent_connections"."provider" in ('anthropic', 'openai', 'cursor', 'devin', 'capy', 'fake'));--> statement-breakpoint
ALTER TABLE "agent_connections" ADD COLUMN "access_kind" text DEFAULT 'key' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_connections" ALTER COLUMN "access_kind" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "agent_connections" ADD CONSTRAINT "agent_connections_access_kind_check" CHECK ("agent_connections"."access_kind" in ('key', 'oauth', 'routine', 'device'));--> statement-breakpoint
ALTER TABLE "agent_runs" RENAME COLUMN "credential_id" TO "connection_id";--> statement-breakpoint
ALTER TABLE "agent_runs" RENAME CONSTRAINT "agent_runs_credential_fk" TO "agent_runs_connection_fk";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "access" text;--> statement-breakpoint
UPDATE "agent_runs" SET "access" = CASE WHEN "connection_id" IS NULL AND "harness" IN ('claude', 'codex') THEN 'mirror' ELSE 'key' END;--> statement-breakpoint
ALTER TABLE "agent_runs" ALTER COLUMN "access" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_access_check" CHECK ("agent_runs"."access" in ('credits', 'key', 'oauth', 'routine', 'device', 'mirror'));--> statement-breakpoint
ALTER TABLE "triggers" RENAME COLUMN "credential_id" TO "connection_id";--> statement-breakpoint
ALTER TABLE "triggers" RENAME CONSTRAINT "triggers_credential_fk" TO "triggers_connection_fk";
