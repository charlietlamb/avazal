ALTER TABLE "mail_sending_domains" ADD COLUMN "first_checked_at" timestamp with time zone;--> statement-breakpoint
UPDATE "mail_sending_domains" SET "first_checked_at" = "checked_at";--> statement-breakpoint
ALTER TABLE "mail_sending_domains" ALTER COLUMN "first_checked_at" SET NOT NULL;
