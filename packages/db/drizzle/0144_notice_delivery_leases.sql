SET LOCAL lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_mention" boolean;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_organization_id" text;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_user_id" text;--> statement-breakpoint
ALTER TABLE "chat_deliveries" ADD COLUMN "notice_payload" "bytea";
