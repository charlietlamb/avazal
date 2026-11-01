CREATE TABLE "chat_sidebar_sections" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"external_id" text,
	"type" text NOT NULL,
	"name" "bytea",
	"emoji" "bytea",
	"position" integer NOT NULL,
	"collapsed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_sidebar_sections_id_org_key" UNIQUE("id","organization_id"),
	CONSTRAINT "chat_sidebar_sections_type_check" CHECK ("chat_sidebar_sections"."type" in ('stars', 'standard', 'channels', 'direct_messages', 'slack_connect', 'recent_apps', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "chat_sidebar_section_items" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"section_id" text NOT NULL,
	"organization_id" text NOT NULL,
	CONSTRAINT "chat_sidebar_section_items_account_id_conversation_id_pk" PRIMARY KEY("account_id","conversation_id")
);
--> statement-breakpoint
ALTER TABLE "chat_sidebar_sections" ADD CONSTRAINT "chat_sidebar_sections_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sidebar_section_items" ADD CONSTRAINT "chat_sidebar_section_items_section_fk" FOREIGN KEY ("section_id","organization_id") REFERENCES "public"."chat_sidebar_sections"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sidebar_section_items" ADD CONSTRAINT "chat_sidebar_section_items_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chat_sidebar_sections_built_in_idx" ON "chat_sidebar_sections" USING btree ("account_id","type") WHERE "chat_sidebar_sections"."type" not in ('standard', 'unknown');--> statement-breakpoint
CREATE INDEX "chat_sidebar_sections_account_position_idx" ON "chat_sidebar_sections" USING btree ("account_id","position");--> statement-breakpoint
CREATE INDEX "chat_sidebar_section_items_section_idx" ON "chat_sidebar_section_items" USING btree ("section_id");