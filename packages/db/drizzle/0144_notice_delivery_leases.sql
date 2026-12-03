SET LOCAL lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_mention" boolean;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_organization_id" text;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_user_id" text;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_payload" "bytea";--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE INDEX "chat_deliveries_notice_recipient_idx" ON "chat_deliveries" USING btree ("notice_organization_id","notice_user_id","received_at") WHERE "chat_deliveries"."notice_payload" is not null;
