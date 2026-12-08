SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "asks_addressee_idx" ON "ledger"."asks" USING btree ("org_id","addressee","last_asked_at" desc);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "work_items_last_idx" ON "ledger"."work_items" USING btree ("org_id","last_at" desc,"id" desc);