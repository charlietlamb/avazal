TRUNCATE TABLE "mail_threads", "mail_labels", "mail_outbox", "mail_events", "mail_delivery_failures", "mail_recipient_suppressions" CASCADE;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "cc_address" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "headers" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_message_bodies" ALTER COLUMN "attachments" DROP DEFAULT;--> statement-breakpoint
DROP INDEX "mail_messages_rfc822_id_idx";--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" DROP CONSTRAINT "mail_delivery_failures_report_message_id_recipient_pk";--> statement-breakpoint
ALTER TABLE "mail_recipient_suppressions" DROP CONSTRAINT "mail_recipient_suppressions_account_id_address_pk";--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ALTER COLUMN "recipient" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ALTER COLUMN "diagnostic" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_labels" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "from_address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "to_address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "cc_address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "headers" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "subject" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ALTER COLUMN "snippet" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_message_bodies" ALTER COLUMN "sealed_text" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_message_bodies" ALTER COLUMN "sealed_html" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_message_bodies" ALTER COLUMN "attachments" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_outbox" ALTER COLUMN "message" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_outbox" ALTER COLUMN "last_error" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_recipient_suppressions" ALTER COLUMN "address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_recipient_suppressions" ALTER COLUMN "reason" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_threads" ALTER COLUMN "subject" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_threads" ALTER COLUMN "snippet" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ADD COLUMN "recipient_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "from_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "rfc822_lookup" "bytea";--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "search_terms" integer[] DEFAULT '{}'::int4[] NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "auto_submitted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_recipient_suppressions" ADD COLUMN "address_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ADD CONSTRAINT "mail_delivery_failures_report_message_id_recipient_lookup_pk" PRIMARY KEY("report_message_id","recipient_lookup");--> statement-breakpoint
ALTER TABLE "mail_recipient_suppressions" ADD CONSTRAINT "mail_recipient_suppressions_account_id_address_lookup_pk" PRIMARY KEY("account_id","address_lookup");--> statement-breakpoint
CREATE INDEX "mail_messages_rfc822_lookup_idx" ON "mail_messages" USING btree ("account_id","rfc822_lookup");--> statement-breakpoint
CREATE INDEX "mail_messages_from_lookup_idx" ON "mail_messages" USING btree ("account_id","from_lookup");--> statement-breakpoint
CREATE INDEX "mail_messages_search_terms_idx" ON "mail_messages" USING gin ("search_terms");