CREATE TABLE "todo_field" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"source_provider" text NOT NULL,
	"source_workspace_id" text NOT NULL,
	"source_list_id" text NOT NULL,
	"definition" "bytea" NOT NULL,
	"agent" boolean NOT NULL,
	"default_visible" boolean NOT NULL,
	"after_field_id" text,
	"slack_column_id" text,
	"sync" jsonb,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "todo_field_tenant_unique" UNIQUE("id","organization_id")
);
--> statement-breakpoint
CREATE TABLE "todo_field_value" (
	"field_id" uuid NOT NULL,
	"work_item_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"value" "bytea" NOT NULL,
	"updated_by_user_id" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "todo_field_value_field_id_work_item_id_pk" PRIMARY KEY("field_id","work_item_id")
);
--> statement-breakpoint
CREATE TABLE "todo_view_field" (
	"field_id" uuid NOT NULL,
	"view_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"visible" boolean NOT NULL,
	CONSTRAINT "todo_view_field_field_id_view_id_pk" PRIMARY KEY("field_id","view_id")
);
--> statement-breakpoint
CREATE TABLE "work_item_agent_claim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_item_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"agent" jsonb NOT NULL,
	"target" jsonb,
	"run_id" text,
	"linked_from" text NOT NULL,
	"via_user_id" text,
	"links" jsonb NOT NULL,
	"heartbeat_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "work_item_agent_claim_linked_from_check" CHECK ("work_item_agent_claim"."linked_from" in ('run', 'mcp', 'api', 'slack_thread', 'slack_cell', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "captain" jsonb;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_tenant_unique" UNIQUE("id","organization_id");--> statement-breakpoint
ALTER TABLE "todo_field" ADD CONSTRAINT "todo_field_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "todo_field_value" ADD CONSTRAINT "todo_field_value_field_fk" FOREIGN KEY ("field_id","organization_id") REFERENCES "public"."todo_field"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "todo_field_value" ADD CONSTRAINT "todo_field_value_item_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "todo_view_field" ADD CONSTRAINT "todo_view_field_field_fk" FOREIGN KEY ("field_id","organization_id") REFERENCES "public"."todo_field"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD CONSTRAINT "work_item_agent_claim_item_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_agent_claim" ADD CONSTRAINT "work_item_agent_claim_run_fk" FOREIGN KEY ("run_id","organization_id") REFERENCES "public"."agent_runs"("id","organization_id") ON DELETE SET NULL ("run_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "todo_field_source_idx" ON "todo_field" USING btree ("organization_id","source_provider","source_workspace_id","source_list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "todo_field_agent_unique" ON "todo_field" USING btree ("organization_id","source_provider","source_workspace_id","source_list_id") WHERE "todo_field"."agent";--> statement-breakpoint
CREATE INDEX "todo_field_value_item_idx" ON "todo_field_value" USING btree ("work_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_item_agent_claim_active_unique" ON "work_item_agent_claim" USING btree ("work_item_id") WHERE "work_item_agent_claim"."ended_at" is null;
