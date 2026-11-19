CREATE TABLE "github_delivery" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"installation_id" text,
	"repository_id" text,
	"facts" jsonb NOT NULL,
	"received_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "github_install_intent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"github_account_id" text,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "github_installation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"github_owner_id" text NOT NULL,
	"repository_ids" jsonb NOT NULL,
	"bound_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key_number" serial NOT NULL,
	"organization_id" text NOT NULL,
	"source_provider" text NOT NULL,
	"source_workspace_id" text NOT NULL,
	"source_list_id" text NOT NULL,
	"source_row_id" text NOT NULL,
	"merge_enabled" boolean DEFAULT false NOT NULL,
	"merge_revision" integer DEFAULT 0 NOT NULL,
	"merge_actor_id" text,
	"merge_enabled_at" timestamp with time zone,
	CONSTRAINT "work_item_key_number_unique" UNIQUE("key_number"),
	CONSTRAINT "work_item_source_unique" UNIQUE("organization_id","source_provider","source_workspace_id","source_list_id","source_row_id")
);
--> statement-breakpoint
ALTER TABLE "github_install_intent" ADD CONSTRAINT "github_install_intent_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_install_intent" ADD CONSTRAINT "github_install_intent_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_install_intent" ADD CONSTRAINT "github_install_intent_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_installation" ADD CONSTRAINT "github_installation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_merge_actor_id_user_id_fk" FOREIGN KEY ("merge_actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;