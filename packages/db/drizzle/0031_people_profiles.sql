CREATE TABLE "people_profiles" (
	"account_id" text NOT NULL,
	"resource_name" text NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"emails" text[] NOT NULL,
	"name" text,
	"photo_url" text,
	"company" text,
	"title" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "people_profiles_account_id_resource_name_pk" PRIMARY KEY("account_id","resource_name")
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "photo_url" text;--> statement-breakpoint
ALTER TABLE "people_profiles" ADD CONSTRAINT "people_profiles_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "people_profiles_emails_idx" ON "people_profiles" USING gin ("emails");