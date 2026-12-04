CREATE TABLE "ledger"."slack_backfills" (
	"org_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"source_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"generation" integer NOT NULL,
	"depth_days" integer NOT NULL,
	"state" text DEFAULT 'running' NOT NULL,
	"history_cursor" text,
	"history_done" boolean DEFAULT false NOT NULL,
	"threads" text[] NOT NULL,
	"thread" text,
	"reply_cursor" text,
	"pages" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "slack_backfills_org_id_batch_id_pk" PRIMARY KEY("org_id","batch_id"),
	CONSTRAINT "slack_backfills_state_check" CHECK ("ledger"."slack_backfills"."state" in ('running', 'done', 'stopped'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."slack_home_users" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"slack_user_id" text NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	CONSTRAINT "slack_home_users_org_id_source_id_slack_user_id_pk" PRIMARY KEY("org_id","source_id","slack_user_id")
);
--> statement-breakpoint
ALTER TABLE "ledger"."slack_installs" ADD COLUMN "members_may_choose" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."slack_backfills" ADD CONSTRAINT "slack_backfills_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."slack_home_users" ADD CONSTRAINT "slack_home_users_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;