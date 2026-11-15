DROP TABLE "mail_delivery_failures" CASCADE;--> statement-breakpoint
DROP TABLE "mail_recipient_suppressions" CASCADE;--> statement-breakpoint
DROP TABLE "mail_sending_domains" CASCADE;--> statement-breakpoint
ALTER TABLE "mail_messages" DROP COLUMN "delivery_report";--> statement-breakpoint
ALTER TABLE "mail_outbox" DROP COLUMN "acknowledged";