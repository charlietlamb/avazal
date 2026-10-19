CREATE TABLE "mail_classifications" (
	"message_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"account_id" text NOT NULL,
	"thread_id" text NOT NULL,
	"tab" text NOT NULL,
	"source" text NOT NULL,
	"from_person" real,
	"needs_reply" real,
	"labels" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model" text,
	"classified_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sender_overrides" (
	"organization_id" text NOT NULL,
	"account_id" text NOT NULL,
	"sender_email" text NOT NULL,
	"action" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sender_overrides_account_id_sender_email_pk" PRIMARY KEY("account_id","sender_email")
);
--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "cc_address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "headers" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "provider_labels" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_classifications" ADD CONSTRAINT "mail_classifications_message_fk" FOREIGN KEY ("message_id","organization_id") REFERENCES "public"."mail_messages"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sender_overrides" ADD CONSTRAINT "sender_overrides_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_classifications_thread_idx" ON "mail_classifications" USING btree ("thread_id");