TRUNCATE TABLE "ai_settings", "smart_labels", "sender_overrides", "smart_label_overrides", "mail_drafts", "mail_compose_drafts", "contacts", "contact_emails", "contact_interactions", "people_profiles", "calendar_calendars", "calendar_events", "calendar_holds" CASCADE;--> statement-breakpoint
DELETE FROM "google_sync_states" WHERE "resource" LIKE 'people:%' OR "resource" LIKE 'calendar:%';--> statement-breakpoint
DROP INDEX "contacts_name_trgm_idx";--> statement-breakpoint
DROP INDEX "contact_emails_address_trgm_idx";--> statement-breakpoint
DROP INDEX "people_profiles_emails_idx";--> statement-breakpoint
DROP INDEX "smart_labels_user_name_idx";--> statement-breakpoint
DROP INDEX "contact_interactions_address_idx";--> statement-breakpoint
ALTER TABLE "contact_emails" DROP CONSTRAINT "contact_emails_organization_id_user_id_address_pk";--> statement-breakpoint
ALTER TABLE "contact_interactions" DROP CONSTRAINT "contact_interactions_organization_id_user_id_source_id_kind_address_pk";--> statement-breakpoint
ALTER TABLE "sender_overrides" DROP CONSTRAINT "sender_overrides_account_id_sender_email_pk";--> statement-breakpoint
ALTER TABLE "smart_label_overrides" DROP CONSTRAINT "smart_label_overrides_label_id_account_id_sender_email_pk";--> statement-breakpoint
ALTER TABLE "ai_settings" ALTER COLUMN "instructions" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "ai_settings" ALTER COLUMN "instructions" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "to_addresses" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "cc_addresses" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "bcc_addresses" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "subject" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "body" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "attachments" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "attachments" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "ai_settings" ALTER COLUMN "instructions" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "calendar_calendars" ALTER COLUMN "summary" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "calendar_events" ALTER COLUMN "title" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "calendar_events" ALTER COLUMN "attendees" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "calendar_events" ALTER COLUMN "organizer" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "calendar_events" ALTER COLUMN "meeting_link" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "calendar_holds" ALTER COLUMN "label" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "chat_members" ALTER COLUMN "status" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "to_addresses" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "cc_addresses" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "bcc_addresses" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "subject" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "body" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "from_address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" ALTER COLUMN "attachments" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "company" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "title" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "photo_url" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "name_override" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contact_emails" ALTER COLUMN "address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contact_interactions" ALTER COLUMN "address" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "contact_interactions" ALTER COLUMN "display_name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "status" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "edited_body" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "attachments" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "proposed_slots" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "mail_drafts" ALTER COLUMN "acceptance" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "people_profiles" ALTER COLUMN "emails" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "people_profiles" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "people_profiles" ALTER COLUMN "photo_url" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "people_profiles" ALTER COLUMN "company" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "people_profiles" ALTER COLUMN "title" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "sender_overrides" ALTER COLUMN "sender_email" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "smart_labels" ALTER COLUMN "name" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "smart_labels" ALTER COLUMN "description" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "smart_label_overrides" ALTER COLUMN "sender_email" SET DATA TYPE bytea USING NULL;--> statement-breakpoint
ALTER TABLE "ai_settings" ADD COLUMN "organization_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_emails" ADD COLUMN "address_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_interactions" ADD COLUMN "address_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "people_profiles" ADD COLUMN "search_terms" "int4"[] DEFAULT '{}'::int4[] NOT NULL;--> statement-breakpoint
ALTER TABLE "sender_overrides" ADD COLUMN "sender_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "smart_label_overrides" ADD COLUMN "sender_lookup" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_emails" ADD CONSTRAINT "contact_emails_organization_id_user_id_address_lookup_pk" PRIMARY KEY("organization_id","user_id","address_lookup");--> statement-breakpoint
ALTER TABLE "contact_interactions" ADD CONSTRAINT "contact_interactions_organization_id_user_id_source_id_kind_address_lookup_pk" PRIMARY KEY("organization_id","user_id","source_id","kind","address_lookup");--> statement-breakpoint
ALTER TABLE "sender_overrides" ADD CONSTRAINT "sender_overrides_account_id_sender_lookup_pk" PRIMARY KEY("account_id","sender_lookup");--> statement-breakpoint
ALTER TABLE "smart_label_overrides" ADD CONSTRAINT "smart_label_overrides_label_id_account_id_sender_lookup_pk" PRIMARY KEY("label_id","account_id","sender_lookup");--> statement-breakpoint
CREATE INDEX "people_profiles_search_terms_idx" ON "people_profiles" USING gin ("search_terms");--> statement-breakpoint
CREATE INDEX "smart_labels_user_idx" ON "smart_labels" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contact_interactions_address_idx" ON "contact_interactions" USING btree ("organization_id","user_id","address_lookup");
