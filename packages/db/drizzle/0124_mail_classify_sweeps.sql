CREATE TABLE "mail_classify_sweeps" (
	"message_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"swept_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mail_classify_sweeps" ADD CONSTRAINT "mail_classify_sweeps_message_fk" FOREIGN KEY ("message_id","organization_id") REFERENCES "public"."mail_messages"("id","organization_id") ON DELETE cascade ON UPDATE no action;