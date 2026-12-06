CREATE TABLE "ledger"."ask_cursors" (
	"org_id" text PRIMARY KEY NOT NULL,
	"seq" bigint DEFAULT 0 NOT NULL,
	"epoch" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger"."ask_jobs" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"reason" text,
	"due_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ask_jobs_org_id_event_id_pk" PRIMARY KEY("org_id","event_id"),
	CONSTRAINT "ask_jobs_state_check" CHECK ("ledger"."ask_jobs"."state" in ('pending', 'leased', 'done', 'skipped', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."ask_labels" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"question" text NOT NULL,
	"version_hash" "bytea" NOT NULL,
	"p" real NOT NULL,
	"subject_ask_id" text,
	"model" text NOT NULL,
	"policy_version" text NOT NULL,
	"seq" bigint NOT NULL,
	CONSTRAINT "ask_labels_org_id_event_id_question_version_hash_pk" PRIMARY KEY("org_id","event_id","question","version_hash"),
	CONSTRAINT "ask_labels_p_check" CHECK ("ledger"."ask_labels"."p" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "ledger"."asks" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"root" text NOT NULL,
	"addressee" text NOT NULL,
	"asker" text NOT NULL,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"first_event_id" text NOT NULL,
	"last_event_id" text NOT NULL,
	"last_asked_at" timestamp with time zone NOT NULL,
	"seq" bigint NOT NULL,
	"until_seq" bigint,
	CONSTRAINT "asks_org_id_id_seq_pk" PRIMARY KEY("org_id","id","seq"),
	CONSTRAINT "asks_range_check" CHECK ("ledger"."asks"."until_seq" is null or "ledger"."asks"."until_seq" > "ledger"."asks"."seq"),
	CONSTRAINT "asks_kind_check" CHECK ("ledger"."asks"."kind" in ('reply', 'decide')),
	CONSTRAINT "asks_reason_check" CHECK ("ledger"."asks"."reason" in ('mention', 'thread', 'review'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."inbox_marks" (
	"org_id" text NOT NULL,
	"person_id" text NOT NULL,
	"ask_id" text NOT NULL,
	"done_seq" bigint,
	"snoozed_until" timestamp with time zone,
	"dismissed" text,
	"seen_seq" bigint,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "inbox_marks_org_id_person_id_ask_id_pk" PRIMARY KEY("org_id","person_id","ask_id"),
	CONSTRAINT "inbox_marks_dismissed_check" CHECK ("ledger"."inbox_marks"."dismissed" in ('not_mine', 'not_ask'))
);
--> statement-breakpoint
ALTER TABLE "ledger"."usage" DROP CONSTRAINT "usage_meter_check";--> statement-breakpoint
CREATE INDEX "ask_jobs_due_idx" ON "ledger"."ask_jobs" USING btree ("due_at") WHERE "ledger"."ask_jobs"."state" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "asks_current_idx" ON "ledger"."asks" USING btree ("org_id","id") WHERE "ledger"."asks"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "asks_open_idx" ON "ledger"."asks" USING btree ("org_id","addressee","last_asked_at" desc) WHERE "ledger"."asks"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "asks_root_idx" ON "ledger"."asks" USING btree ("org_id","root") WHERE "ledger"."asks"."until_seq" is null;--> statement-breakpoint
ALTER TABLE "ledger"."usage" ADD CONSTRAINT "usage_meter_check" CHECK ("ledger"."usage"."meter" in ('events', 'bytes', 'runs', 'fit', 'links', 'asks'));