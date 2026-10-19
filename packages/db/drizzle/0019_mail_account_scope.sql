ALTER TABLE "mail_accounts" ADD COLUMN "scope" text;--> statement-breakpoint
ALTER TABLE "mail_accounts" ADD COLUMN "permission_requested_at" timestamp with time zone;