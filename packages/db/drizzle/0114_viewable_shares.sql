CREATE TABLE "viewable_shares" (
	"token" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"viewable_id" text NOT NULL,
	"enabled_by" text NOT NULL,
	"enabled_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "viewable_shares" ADD CONSTRAINT "viewable_shares_enabled_by_user_id_fk" FOREIGN KEY ("enabled_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "viewable_shares_viewable_idx" ON "viewable_shares" USING btree ("organization_id","viewable_id");