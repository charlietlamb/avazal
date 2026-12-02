CREATE TABLE "native_slack_inbox" (
	"workspace_id" text NOT NULL,
	"delivery_id" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"available_at" timestamp with time zone,
	"payload" "bytea",
	CONSTRAINT "native_slack_inbox_workspace_id_delivery_id_pk" PRIMARY KEY("workspace_id","delivery_id"),
	CONSTRAINT "native_slack_inbox_pending_check" CHECK (("native_slack_inbox"."available_at" is null) = ("native_slack_inbox"."payload" is null))
);
--> statement-breakpoint
ALTER TABLE "native_slack_inbox" ADD CONSTRAINT "native_slack_inbox_workspace_id_chat_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."chat_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "native_slack_inbox_pending_idx" ON "native_slack_inbox" USING btree ("available_at") WHERE "native_slack_inbox"."available_at" is not null;