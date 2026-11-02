CREATE TABLE "chat_task_views" (
	"user_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"source_key" text NOT NULL,
	"view" "bytea" NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_task_views_user_id_organization_id_source_key_pk" PRIMARY KEY("user_id","organization_id","source_key")
);
--> statement-breakpoint
ALTER TABLE "chat_task_views" ADD CONSTRAINT "chat_task_views_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;