CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "contacts_name_trgm_idx" ON "contacts" USING gin (coalesce("name_override", "name") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "contact_emails_address_trgm_idx" ON "contact_emails" USING gin ("address" gin_trgm_ops);