CREATE TABLE "ledger"."gmail_mailboxes" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"mailbox_id" text NOT NULL,
	"user_id" text NOT NULL,
	"email" text NOT NULL,
	"labels" text[] DEFAULT '{INBOX}'::text[] NOT NULL,
	"since" timestamp with time zone NOT NULL,
	"cursor_at" text,
	"cursor_id" text,
	"state" text NOT NULL,
	CONSTRAINT "gmail_mailboxes_org_id_source_id_pk" PRIMARY KEY("org_id","source_id"),
	CONSTRAINT "gmail_mailbox_state_check" CHECK ("ledger"."gmail_mailboxes"."state" in ('active', 'disconnected'))
);
--> statement-breakpoint
ALTER TABLE "ledger"."sources" ADD COLUMN "private_to" text;--> statement-breakpoint
ALTER TABLE "ledger"."gmail_mailboxes" ADD CONSTRAINT "gmail_mailboxes_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gmail_mailboxes_mailbox_idx" ON "ledger"."gmail_mailboxes" USING btree ("org_id","mailbox_id");--> statement-breakpoint
CREATE INDEX "gmail_mailboxes_state_idx" ON "ledger"."gmail_mailboxes" USING btree ("state");