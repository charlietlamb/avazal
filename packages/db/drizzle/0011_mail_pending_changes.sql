CREATE TABLE "mail_pending_changes" (
	"message_id" text NOT NULL,
	"field" text NOT NULL,
	"action" text NOT NULL,
	"organization_id" text NOT NULL,
	"account_id" text NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	"pushed_at" timestamp with time zone,
	CONSTRAINT "mail_pending_changes_message_id_field_pk" PRIMARY KEY("message_id","field")
);
--> statement-breakpoint
ALTER TABLE "mail_pending_changes" ADD CONSTRAINT "mail_pending_changes_message_fk" FOREIGN KEY ("message_id","organization_id") REFERENCES "public"."mail_messages"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_pending_changes_unpushed_idx" ON "mail_pending_changes" USING btree ("account_id","requested_at") WHERE "mail_pending_changes"."pushed_at" IS NULL;