CREATE TABLE "ledger"."fires" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"trigger_id" text NOT NULL,
	"work_id" text NOT NULL,
	"cause" text NOT NULL,
	"event_id" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"outcome" text,
	"reason" text,
	"delivery" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "fires_org_id_id_pk" PRIMARY KEY("org_id","id"),
	CONSTRAINT "fires_state_check" CHECK ("ledger"."fires"."state" in ('pending', 'leased', 'done', 'failed')),
	CONSTRAINT "fires_outcome_check" CHECK ("ledger"."fires"."outcome" in ('sent', 'not_sent', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."trigger_cursors" (
	"org_id" text PRIMARY KEY NOT NULL,
	"seq" bigint DEFAULT 0 NOT NULL,
	"epoch" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger"."triggers" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"owner_id" text NOT NULL,
	"spec" "bytea" NOT NULL,
	"types" text[] NOT NULL,
	"enabled" boolean NOT NULL,
	"enabled_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "triggers_org_id_id_pk" PRIMARY KEY("org_id","id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "fires_cause_idx" ON "ledger"."fires" USING btree ("org_id","trigger_id","work_id","cause");--> statement-breakpoint
CREATE INDEX "fires_trigger_idx" ON "ledger"."fires" USING btree ("org_id","trigger_id","created_at");--> statement-breakpoint
CREATE INDEX "fires_pending_idx" ON "ledger"."fires" USING btree ("created_at") WHERE "ledger"."fires"."state" = 'pending';--> statement-breakpoint
CREATE INDEX "triggers_owner_idx" ON "ledger"."triggers" USING btree ("org_id","owner_id");--> statement-breakpoint
CREATE INDEX "triggers_enabled_idx" ON "ledger"."triggers" USING btree ("org_id") WHERE "ledger"."triggers"."enabled";--> statement-breakpoint
CREATE INDEX "work_members_seq_idx" ON "ledger"."work_members" USING btree ("org_id","seq");