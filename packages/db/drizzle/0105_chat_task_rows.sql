CREATE TABLE "chat_task_rows" (
	"workspace_id" text NOT NULL,
	"file_id" text NOT NULL,
	"item_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"title" "bytea" NOT NULL,
	"assignee_ids" text[] NOT NULL,
	"creator_id" text,
	"status" text,
	"done" boolean NOT NULL,
	"comment_count" integer NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_task_rows_workspace_id_file_id_item_id_pk" PRIMARY KEY("workspace_id","file_id","item_id")
);
--> statement-breakpoint
ALTER TABLE "chat_task_rows" ADD CONSTRAINT "chat_task_rows_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;