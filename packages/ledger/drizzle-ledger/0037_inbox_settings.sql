CREATE TABLE "ledger"."inbox_settings" (
	"org_id" text NOT NULL,
	"person_id" text NOT NULL,
	"sensitivity" text NOT NULL,
	"note" text NOT NULL,
	"picks" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "inbox_settings_org_id_person_id_pk" PRIMARY KEY("org_id","person_id"),
	CONSTRAINT "inbox_settings_sensitivity_check" CHECK ("ledger"."inbox_settings"."sensitivity" in ('quiet', 'balanced', 'all')),
	CONSTRAINT "inbox_settings_note_check" CHECK (char_length("ledger"."inbox_settings"."note") <= 280)
);
