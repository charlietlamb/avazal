CREATE TABLE "ledger"."inbox_dms" (
	"org_id" text NOT NULL,
	"person_id" text NOT NULL,
	"ask_id" text NOT NULL,
	"outcome" text,
	"reason" text,
	"created_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "inbox_dms_org_id_person_id_ask_id_pk" PRIMARY KEY("org_id","person_id","ask_id"),
	CONSTRAINT "inbox_dms_outcome_check" CHECK ("ledger"."inbox_dms"."outcome" in ('sent', 'not_sent', 'unknown'))
);
--> statement-breakpoint
ALTER TABLE "ledger"."inbox_settings" ADD COLUMN "slack_dms_at" timestamp with time zone;