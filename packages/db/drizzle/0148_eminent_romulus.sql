ALTER TABLE "agent_asks" ADD COLUMN "request_id" text;--> statement-breakpoint
ALTER TABLE "agent_asks" ADD COLUMN "request_hash" text;--> statement-breakpoint
ALTER TABLE "agent_asks" ADD COLUMN "blocker" boolean;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_asks_request_idx" ON "agent_asks" USING btree ("run_id","request_id");