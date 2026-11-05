CREATE INDEX IF NOT EXISTS "smart_label_overrides_account_sender_idx" ON "smart_label_overrides" USING btree ("account_id","sender_lookup");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mail_drafts_account_idx" ON "mail_drafts" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mail_messages_account_date_idx" ON "mail_messages" USING btree ("account_id","internal_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mail_outbox_source_idx" ON "mail_outbox" USING btree ("source","source_id","created_at" DESC NULLS LAST);