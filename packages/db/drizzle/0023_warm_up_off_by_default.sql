ALTER TABLE "mail_sending_domains" ALTER COLUMN "warm_up" SET DEFAULT false;--> statement-breakpoint
UPDATE "mail_sending_domains" SET "warm_up" = false;
