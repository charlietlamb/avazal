CREATE TABLE "document_access_confirmations" (
	"user_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"remote_object_id" text NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "document_access_confirmations_user_id_workspace_id_remote_object_id_pk" PRIMARY KEY("user_id","workspace_id","remote_object_id")
);
--> statement-breakpoint
ALTER TABLE "document_access_confirmations" ADD CONSTRAINT "document_access_confirmations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_access_confirmations" ADD CONSTRAINT "document_access_confirmations_workspace_id_chat_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."chat_workspaces"("id") ON DELETE cascade ON UPDATE no action;