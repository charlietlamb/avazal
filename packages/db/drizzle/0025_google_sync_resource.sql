ALTER TABLE "google_sync_states" DROP CONSTRAINT "mail_sync_states_account_fk";--> statement-breakpoint
ALTER TABLE "google_sync_states" DROP CONSTRAINT "mail_sync_states_pkey";--> statement-breakpoint
ALTER TABLE "google_sync_states" ADD COLUMN "resource" text DEFAULT 'gmail' NOT NULL;--> statement-breakpoint
ALTER TABLE "google_sync_states" ADD CONSTRAINT "google_sync_states_account_id_resource_pk" PRIMARY KEY("account_id","resource");--> statement-breakpoint
ALTER TABLE "google_sync_states" ADD CONSTRAINT "google_sync_states_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;
