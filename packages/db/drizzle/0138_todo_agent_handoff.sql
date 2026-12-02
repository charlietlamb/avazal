ALTER TABLE "work_item_agent_claim" ADD COLUMN "launch_run_id" text;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD COLUMN "handoff_mode" text;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD COLUMN "conversation_id" text;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD COLUMN "informed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD COLUMN "delivery_run_id" text;--> statement-breakpoint
CREATE INDEX "work_item_agent_claim_queued_idx" ON "work_item_agent_claim" USING btree ("organization_id","via_user_id") WHERE "work_item_agent_claim"."ended_at" is null and "work_item_agent_claim"."handoff_mode" = 'inform' and "work_item_agent_claim"."informed_at" is null;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD CONSTRAINT "work_item_agent_claim_handoff_mode_check" CHECK ("work_item_agent_claim"."handoff_mode" in ('assign', 'inform', 'start'));