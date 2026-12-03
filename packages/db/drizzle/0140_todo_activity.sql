CREATE TABLE "todo_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"work_item_id" uuid NOT NULL,
	"field_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"change" "bytea" NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "todo_activity" ADD CONSTRAINT "todo_activity_field_fk" FOREIGN KEY ("field_id","organization_id") REFERENCES "public"."todo_field"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "todo_activity" ADD CONSTRAINT "todo_activity_item_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "todo_activity_item_idx" ON "todo_activity" USING btree ("work_item_id","at","id");