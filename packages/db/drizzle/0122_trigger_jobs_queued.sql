ALTER TABLE "agent_runs" ADD COLUMN "routes_queued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trigger_matches" ADD COLUMN "queued_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "agent_runs_unrouted_idx" ON "agent_runs" USING btree ("updated_at") WHERE "agent_runs"."routes_queued_at" is null and "agent_runs"."routes" is not null;--> statement-breakpoint
CREATE INDEX "trigger_matches_unqueued_idx" ON "trigger_matches" USING btree ("created_at") WHERE "trigger_matches"."queued_at" is null and "trigger_matches"."message_source" = 'chat';--> statement-breakpoint
UPDATE "trigger_matches" SET "queued_at" = "created_at" WHERE "queued_at" IS NULL;--> statement-breakpoint
UPDATE "agent_runs" SET "routes_queued_at" = "updated_at" WHERE "routes" IS NOT NULL AND "routes_queued_at" IS NULL;
