ALTER TABLE "agent_asks" DROP CONSTRAINT "agent_asks_status_check";--> statement-breakpoint
ALTER TABLE "agent_asks" ADD COLUMN "request_lookup" bytea;--> statement-breakpoint
ALTER TABLE "agent_asks" ADD COLUMN "request" bytea;--> statement-breakpoint
ALTER TABLE "agent_asks" ADD COLUMN "blocker" boolean;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_asks_request_idx" ON "agent_asks" USING btree ("run_id","request_lookup");--> statement-breakpoint
ALTER TABLE "agent_asks" ADD CONSTRAINT "agent_asks_status_check" CHECK ("agent_asks"."status" in ('pending', 'approved', 'edited', 'dismissed', 'replied', 'withdrawn', 'expired'));
