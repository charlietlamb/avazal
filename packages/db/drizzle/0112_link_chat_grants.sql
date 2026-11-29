ALTER TABLE "access_grants" ADD COLUMN "document_id" text;--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "chat_workspace_id" text;--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "chat_file_id" text;--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "chat_item_id" text;--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "link_token_hash" text;--> statement-breakpoint
ALTER TABLE "chat_files" ADD CONSTRAINT "chat_files_tenant_key" UNIQUE("workspace_id","external_id","organization_id");--> statement-breakpoint
ALTER TABLE "access_grants" DROP CONSTRAINT "access_grants_one_object";--> statement-breakpoint
ALTER TABLE "access_grants" DROP CONSTRAINT "access_grants_one_grantee";--> statement-breakpoint
ALTER TABLE "access_grants" DROP COLUMN "object_id";--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "object_id" text GENERATED ALWAYS AS (coalesce(mail_thread_id, contact_id, calendar_event_id, document_id, chat_workspace_id || ':' || chat_file_id || coalesce('.' || chat_item_id, ''))) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "access_grants" DROP COLUMN "grantee_key";--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "grantee_key" text GENERATED ALWAYS AS (coalesce(grantee_user_id, grantee_conversation_id, link_token_hash, '')) STORED NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "access_grants_live_idx" ON "access_grants" USING btree ("organization_id","object_id","grantee_key") WHERE "access_grants"."revoked_at" is null;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_document_fk" FOREIGN KEY ("document_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_chat_file_fk" FOREIGN KEY ("chat_workspace_id","chat_file_id","organization_id") REFERENCES "public"."chat_files"("workspace_id","external_id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "access_grants_link_idx" ON "access_grants" USING btree ("link_token_hash") WHERE "access_grants"."revoked_at" is null;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_chat_file" CHECK (("access_grants"."chat_file_id" is null) = ("access_grants"."chat_workspace_id" is null) and ("access_grants"."chat_item_id" is null or "access_grants"."chat_file_id" is not null));--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_link_view" CHECK ("access_grants"."link_token_hash" is null or "access_grants"."level" = 'view');--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_one_object" CHECK (num_nonnulls("access_grants"."mail_thread_id", "access_grants"."contact_id", "access_grants"."calendar_event_id", "access_grants"."document_id", "access_grants"."chat_file_id") = 1);--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_one_grantee" CHECK (num_nonnulls("access_grants"."grantee_user_id", "access_grants"."grantee_conversation_id", "access_grants"."link_token_hash") <= 1);
