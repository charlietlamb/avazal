CREATE TABLE "ledger"."restricted_scopes" (
	"org_id" text NOT NULL,
	"key_scope" text NOT NULL,
	"viewers" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "restricted_scopes_org_id_key_scope_pk" PRIMARY KEY("org_id","key_scope")
);
--> statement-breakpoint
CREATE TABLE "ledger"."slack_connections" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"slack_user_id" text NOT NULL,
	"user_id" text NOT NULL,
	"person_id" text NOT NULL,
	"token" "bytea",
	"scopes" text[] NOT NULL,
	"connected_at" timestamp with time zone NOT NULL,
	"synced_at" timestamp with time zone,
	CONSTRAINT "slack_connections_org_id_source_id_slack_user_id_pk" PRIMARY KEY("org_id","source_id","slack_user_id")
);
--> statement-breakpoint
CREATE TABLE "ledger"."slack_memberships" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"slack_user_id" text NOT NULL,
	CONSTRAINT "slack_memberships_org_id_source_id_channel_id_slack_user_id_pk" PRIMARY KEY("org_id","source_id","channel_id","slack_user_id")
);
--> statement-breakpoint
ALTER TABLE "ledger"."slack_channels" ADD COLUMN "restricted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."slack_connections" ADD CONSTRAINT "slack_connections_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."slack_memberships" ADD CONSTRAINT "slack_memberships_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "slack_connections_user_idx" ON "ledger"."slack_connections" USING btree ("org_id","source_id","user_id");--> statement-breakpoint
CREATE INDEX "slack_connections_synced_idx" ON "ledger"."slack_connections" USING btree ("synced_at");--> statement-breakpoint
ALTER TABLE "ledger"."slack_channels" DROP COLUMN "checked_at";--> statement-breakpoint
ALTER TABLE "ledger"."slack_installs" DROP COLUMN "bot_user_id";--> statement-breakpoint
ALTER TABLE "ledger"."slack_installs" DROP COLUMN "scopes";--> statement-breakpoint
ALTER TABLE "ledger"."slack_installs" DROP COLUMN "bot_token";--> statement-breakpoint
ALTER TABLE "ledger"."slack_installs" DROP COLUMN "members_may_choose";--> statement-breakpoint
UPDATE "ledger"."slack_channels" c SET "pause_reason" = 'no_member' FROM "ledger"."source_targets" t WHERE t."org_id" = c."org_id" AND t."source_id" = c."source_id" AND t."target" = c."channel_id" AND t."state" IN ('recording', 'paused', 'removed');--> statement-breakpoint
UPDATE "ledger"."source_targets" t SET "state" = 'removed' FROM "ledger"."slack_installs" i WHERE t."org_id" = i."org_id" AND t."source_id" = i."source_id" AND t."state" IN ('recording', 'paused');
