CREATE TABLE "ledger"."slack_channels" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"team_id" text NOT NULL,
	"name" text NOT NULL,
	"topic" text DEFAULT '' NOT NULL,
	"pause_reason" text,
	"checked_at" timestamp with time zone,
	CONSTRAINT "slack_channels_org_id_source_id_channel_id_pk" PRIMARY KEY("org_id","source_id","channel_id")
);
--> statement-breakpoint
CREATE TABLE "ledger"."slack_installs" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"workspace_key" text NOT NULL,
	"api_app_id" text NOT NULL,
	"team_id" text NOT NULL,
	"enterprise_id" text,
	"is_enterprise_install" boolean NOT NULL,
	"bot_user_id" text NOT NULL,
	"scopes" text[] NOT NULL,
	"bot_token" "bytea",
	"installed_by" text NOT NULL,
	"installed_at" timestamp with time zone NOT NULL,
	"disabled_at" timestamp with time zone,
	"shredded_at" timestamp with time zone,
	CONSTRAINT "slack_installs_org_id_source_id_pk" PRIMARY KEY("org_id","source_id"),
	CONSTRAINT "slack_installs_workspace_key" UNIQUE("workspace_key")
);
--> statement-breakpoint
CREATE TABLE "ledger"."slack_oauth_states" (
	"org_id" text NOT NULL,
	"state_hash" text NOT NULL,
	"admin_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "slack_oauth_states_org_id_state_hash_pk" PRIMARY KEY("org_id","state_hash")
);
--> statement-breakpoint
ALTER TABLE "ledger"."deliveries" ADD COLUMN "message_keys" text[];--> statement-breakpoint
ALTER TABLE "ledger"."slack_channels" ADD CONSTRAINT "slack_channels_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."slack_installs" ADD CONSTRAINT "slack_installs_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "slack_oauth_states_hash_idx" ON "ledger"."slack_oauth_states" USING btree ("state_hash");--> statement-breakpoint
CREATE INDEX "slack_oauth_states_expiry_idx" ON "ledger"."slack_oauth_states" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "deliveries_message_keys_idx" ON "ledger"."deliveries" USING gin ("message_keys");