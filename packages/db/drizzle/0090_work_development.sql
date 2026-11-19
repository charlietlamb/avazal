CREATE TABLE "work_development" (
	"work_item_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"installation_id" text NOT NULL,
	"repository_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"linked_by_user_id" text NOT NULL,
	"revision" integer NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"projection" jsonb
);
--> statement-breakpoint
ALTER TABLE "work_development" ADD CONSTRAINT "work_development_item_tenant_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_installation" ADD CONSTRAINT "github_installation_tenant_unique" UNIQUE("id","organization_id");--> statement-breakpoint
ALTER TABLE "work_development" ADD CONSTRAINT "work_development_installation_tenant_fk" FOREIGN KEY ("installation_id","organization_id") REFERENCES "public"."github_installation"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_development_repo_idx" ON "work_development" USING btree ("installation_id","repository_id");