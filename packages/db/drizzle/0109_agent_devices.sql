CREATE TABLE "agent_device_commands" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"device_id" text NOT NULL,
	"run_id" text,
	"kind" text NOT NULL,
	"payload" "bytea" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	CONSTRAINT "agent_device_commands_kind_check" CHECK ("agent_device_commands"."kind" in ('Start', 'Send'))
);
--> statement-breakpoint
CREATE TABLE "agent_devices" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"clis" jsonb NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_connections" ALTER COLUMN "secret" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_connections" ADD COLUMN "device_id" text;--> statement-breakpoint
ALTER TABLE "agent_device_commands" ADD CONSTRAINT "agent_device_commands_device_id_agent_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."agent_devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_device_commands" ADD CONSTRAINT "agent_device_commands_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_devices" ADD CONSTRAINT "agent_devices_member_fk" FOREIGN KEY ("organization_id","owner_user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_device_commands_pending_idx" ON "agent_device_commands" USING btree ("device_id","created_at") WHERE "agent_device_commands"."done_at" is null;--> statement-breakpoint
CREATE INDEX "agent_devices_owner_idx" ON "agent_devices" USING btree ("organization_id","owner_user_id");--> statement-breakpoint
ALTER TABLE "agent_connections" ADD CONSTRAINT "agent_connections_device_id_agent_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."agent_devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_connections_device_key" ON "agent_connections" USING btree ("device_id","provider");--> statement-breakpoint
ALTER TABLE "agent_connections" ADD CONSTRAINT "agent_connections_device_check" CHECK (("agent_connections"."access_kind" = 'device') = ("agent_connections"."secret" is null) and ("agent_connections"."access_kind" = 'device') = ("agent_connections"."device_id" is not null));--> statement-breakpoint
ALTER TABLE "agent_connections" ADD CONSTRAINT "agent_connections_personal_check" CHECK (not ("agent_connections"."access_kind" in ('routine', 'device') and "agent_connections"."shared"));