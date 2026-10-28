ALTER TABLE "document_bindings" ADD COLUMN "workspace_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "document_bindings" ADD COLUMN "conversation_id" text;--> statement-breakpoint
ALTER TABLE "document_bindings" ADD COLUMN "actor_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "document_bindings" ADD COLUMN "unavailable_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "document_sync_operations" ADD COLUMN "body_write" text DEFAULT 'append-only' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_sync_operations" ADD COLUMN "plan_key" text;