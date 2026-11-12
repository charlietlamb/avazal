CREATE TABLE "agent_identities" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"handle" text NOT NULL,
	"picture" text NOT NULL,
	"photo" "bytea",
	"instructions" "bytea",
	"permissions" jsonb NOT NULL,
	"reach" jsonb NOT NULL,
	"audience" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_identities_audience_check" CHECK ("agent_identities"."audience" in ('owner', 'org'))
);
--> statement-breakpoint
ALTER TABLE "agent_identities" ADD CONSTRAINT "agent_identities_member_fk" FOREIGN KEY ("organization_id","owner_user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_identities_handle_key" ON "agent_identities" USING btree ("organization_id","handle");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_identities_picture_key" ON "agent_identities" USING btree ("picture");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_identities_name_key" ON "agent_identities" USING btree ("organization_id",lower("name"));--> statement-breakpoint
CREATE INDEX "agent_identities_owner_idx" ON "agent_identities" USING btree ("organization_id","owner_user_id");