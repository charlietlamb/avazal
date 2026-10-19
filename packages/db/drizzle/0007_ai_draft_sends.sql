ALTER TABLE "mail_drafts" ADD COLUMN "generated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ADD COLUMN "regeneration_failed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mail_drafts" ADD COLUMN "send_claimed_at" timestamp with time zone;