CREATE TABLE "document_bindings" (
	"document_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"provider" text NOT NULL,
	"remote_workspace_id" text NOT NULL,
	"remote_object_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"base_revision_id" text,
	"refreshed_at" timestamp with time zone,
	CONSTRAINT "document_bindings_remote_unique" UNIQUE("organization_id","provider","remote_workspace_id","remote_object_id")
);
--> statement-breakpoint
CREATE TABLE "document_drafts" (
	"document_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"author_id" text NOT NULL,
	"base_revision_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"generation" integer NOT NULL,
	CONSTRAINT "document_drafts_document_id_author_id_pk" PRIMARY KEY("document_id","author_id"),
	CONSTRAINT "document_drafts_generation" CHECK ("document_drafts"."generation" > 0)
);
--> statement-breakpoint
CREATE TABLE "document_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"parent_revision_id" text,
	"actor_id" text NOT NULL,
	"origin" text NOT NULL,
	"object_key" text NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "document_revisions_document_unique" UNIQUE("id","document_id","organization_id"),
	CONSTRAINT "document_revisions_origin" CHECK ("document_revisions"."origin" in ('native', 'draft', 'remote'))
);
--> statement-breakpoint
CREATE TABLE "document_sync_operations" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"state" text NOT NULL,
	"base_revision_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"draft_generation" integer NOT NULL,
	"next_step" integer DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"fence" integer DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone,
	"retry_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "document_operations_idempotency" UNIQUE("document_id","actor_id","idempotency_key"),
	CONSTRAINT "document_operations_state" CHECK ("document_sync_operations"."state" in ('queued', 'applying', 'unknown', 'conflict', 'verified', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "file_nodes" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"parent_id" text,
	"name" "bytea" NOT NULL,
	"kind" text NOT NULL,
	"revision_id" text,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "file_nodes_tenant_unique" UNIQUE("id","organization_id"),
	CONSTRAINT "file_nodes_kind" CHECK ("file_nodes"."kind" in ('file', 'folder')),
	CONSTRAINT "file_nodes_head_kind" CHECK (("file_nodes"."kind" = 'folder' and "file_nodes"."revision_id" is null) or ("file_nodes"."kind" = 'file' and "file_nodes"."revision_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "document_bindings" ADD CONSTRAINT "document_bindings_node_fk" FOREIGN KEY ("document_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_drafts" ADD CONSTRAINT "document_drafts_node_fk" FOREIGN KEY ("document_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_drafts" ADD CONSTRAINT "document_drafts_revision_fk" FOREIGN KEY ("revision_id","document_id","organization_id") REFERENCES "public"."document_revisions"("id","document_id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_drafts" ADD CONSTRAINT "document_drafts_base_fk" FOREIGN KEY ("base_revision_id","document_id","organization_id") REFERENCES "public"."document_revisions"("id","document_id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_revisions" ADD CONSTRAINT "document_revisions_node_fk" FOREIGN KEY ("document_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_sync_operations" ADD CONSTRAINT "document_operations_node_fk" FOREIGN KEY ("document_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_nodes" ADD CONSTRAINT "file_nodes_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_nodes" ADD CONSTRAINT "file_nodes_parent_fk" FOREIGN KEY ("parent_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_revisions_history_idx" ON "document_revisions" USING btree ("document_id","created_at");--> statement-breakpoint
CREATE INDEX "document_operations_due_idx" ON "document_sync_operations" USING btree ("state","retry_at");--> statement-breakpoint
CREATE INDEX "file_nodes_parent_idx" ON "file_nodes" USING btree ("organization_id","parent_id");