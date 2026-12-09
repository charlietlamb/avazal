CREATE TABLE "ledger"."bot_messages" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"person_id" text,
	"reason" text NOT NULL,
	"refs" text[] DEFAULT '{}'::text[] NOT NULL,
	"source_id" text NOT NULL,
	"channel" text NOT NULL,
	"ts" text,
	"thread_ts" text,
	"links" text[] DEFAULT '{}'::text[] NOT NULL,
	"chars" integer NOT NULL,
	"body" "bytea" NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bot_messages_org_id_id_pk" PRIMARY KEY("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "ledger"."inbox_mutes" (
	"org_id" text NOT NULL,
	"person_id" text NOT NULL,
	"root" text NOT NULL,
	"muted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "inbox_mutes_org_id_person_id_root_pk" PRIMARY KEY("org_id","person_id","root")
);
--> statement-breakpoint
ALTER TABLE "ledger"."inbox_dms" ADD COLUMN "mode" text DEFAULT 'realtime' NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."inbox_settings" ADD COLUMN "quiet_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ledger"."inbox_settings" ADD COLUMN "digested_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "bot_messages_person_idx" ON "ledger"."bot_messages" USING btree ("org_id","person_id","reason","sent_at");--> statement-breakpoint
CREATE INDEX "bot_messages_message_idx" ON "ledger"."bot_messages" USING btree ("channel","ts");--> statement-breakpoint
ALTER TABLE "ledger"."inbox_dms" ADD CONSTRAINT "inbox_dms_mode_check" CHECK ("ledger"."inbox_dms"."mode" in ('realtime', 'digest'));