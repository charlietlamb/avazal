CREATE TABLE "mail_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"source" text NOT NULL,
	"source_id" text NOT NULL,
	"message" jsonb NOT NULL,
	"message_id" text NOT NULL,
	"status" text NOT NULL,
	"send_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claimed_at" timestamp with time zone,
	"last_error" jsonb,
	"provider_message_id" text,
	"provider_thread_id" text,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mail_outbox_message_id_unique" UNIQUE("message_id")
);
--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ADD COLUMN "outbox_id" text;--> statement-breakpoint
ALTER TABLE "mail_drafts" ADD COLUMN "outbox_id" text;--> statement-breakpoint
ALTER TABLE "mail_drafts" ADD COLUMN "send_edited" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD CONSTRAINT "mail_outbox_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD CONSTRAINT "mail_outbox_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD CONSTRAINT "mail_outbox_owner_fk" FOREIGN KEY ("account_id","user_id") REFERENCES "public"."mail_accounts"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_outbox_status_send_at_idx" ON "mail_outbox" USING btree ("status","send_at");--> statement-breakpoint
CREATE INDEX "mail_outbox_unsettled_idx" ON "mail_outbox" USING btree ("updated_at") WHERE "mail_outbox"."settled_at" is null;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ADD CONSTRAINT "mail_compose_drafts_outbox_id_mail_outbox_id_fk" FOREIGN KEY ("outbox_id") REFERENCES "public"."mail_outbox"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_drafts" ADD CONSTRAINT "mail_drafts_outbox_id_mail_outbox_id_fk" FOREIGN KEY ("outbox_id") REFERENCES "public"."mail_outbox"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" DROP COLUMN "send_claimed_at";--> statement-breakpoint
ALTER TABLE "mail_drafts" DROP COLUMN "send_claimed_at";
