CREATE TABLE "resource_access_requests" (
	"user_id" text NOT NULL,
	"source_object_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "resource_access_requests_user_id_source_object_id_pk" PRIMARY KEY("user_id","source_object_id")
);
--> statement-breakpoint
ALTER TABLE "resource_access_requests" ADD CONSTRAINT "resource_access_requests_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
