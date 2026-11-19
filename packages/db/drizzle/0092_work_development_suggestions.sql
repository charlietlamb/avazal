CREATE TABLE "work_development_suggestion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"work_item_id" uuid NOT NULL,
	"generation" integer NOT NULL,
	"pull_id" text NOT NULL,
	"repository_id" text NOT NULL,
	"suggested_by_user_id" text NOT NULL,
	"artifact" jsonb NOT NULL,
	"rejected" boolean DEFAULT false NOT NULL,
	CONSTRAINT "work_development_suggestion_artifact_key" UNIQUE("work_item_id","generation","repository_id","pull_id")
);
--> statement-breakpoint
ALTER TABLE "work_development_suggestion" ADD CONSTRAINT "work_development_suggestion_item_tenant_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;