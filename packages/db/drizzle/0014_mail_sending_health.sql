CREATE TABLE "mail_delivery_failures" (
	"report_message_id" text NOT NULL,
	"recipient" text NOT NULL,
	"account_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"outbox_id" text,
	"sent_message_id" text,
	"status_code" text NOT NULL,
	"class" text NOT NULL,
	"receiver" text NOT NULL,
	"diagnostic" text,
	"reported_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mail_delivery_failures_report_message_id_recipient_pk" PRIMARY KEY("report_message_id","recipient")
);
--> statement-breakpoint
CREATE TABLE "mail_recipient_suppressions" (
	"account_id" text NOT NULL,
	"address" text NOT NULL,
	"organization_id" text NOT NULL,
	"reason" text NOT NULL,
	"source_report_message_id" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mail_recipient_suppressions_account_id_address_pk" PRIMARY KEY("account_id","address")
);
--> statement-breakpoint
CREATE TABLE "mail_sending_domains" (
	"organization_id" text NOT NULL,
	"domain" text NOT NULL,
	"checks" jsonb NOT NULL,
	"postmaster" jsonb,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mail_sending_domains_organization_id_domain_pk" PRIMARY KEY("organization_id","domain")
);
--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ADD CONSTRAINT "mail_delivery_failures_outbox_id_mail_outbox_id_fk" FOREIGN KEY ("outbox_id") REFERENCES "public"."mail_outbox"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ADD CONSTRAINT "mail_delivery_failures_sent_message_id_mail_messages_id_fk" FOREIGN KEY ("sent_message_id") REFERENCES "public"."mail_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_delivery_failures" ADD CONSTRAINT "mail_delivery_failures_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_recipient_suppressions" ADD CONSTRAINT "mail_recipient_suppressions_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_sending_domains" ADD CONSTRAINT "mail_sending_domains_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_delivery_failures_account_reported_idx" ON "mail_delivery_failures" USING btree ("account_id","reported_at");--> statement-breakpoint
CREATE INDEX "mail_delivery_failures_sent_message_idx" ON "mail_delivery_failures" USING btree ("sent_message_id");