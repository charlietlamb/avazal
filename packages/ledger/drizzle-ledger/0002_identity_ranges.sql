CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA "ledger";--> statement-breakpoint
ALTER TABLE "ledger"."identities" ADD CONSTRAINT "identities_range_excl" EXCLUDE USING gist ("org_id" WITH =, "actor" WITH =, "person_id" WITH =, int8range("seq", "until_seq") WITH &&);--> statement-breakpoint
ALTER TABLE "ledger"."identities" ADD CONSTRAINT "identities_applied_excl" EXCLUDE USING gist ("org_id" WITH =, "actor" WITH =, int8range("seq", "until_seq") WITH &&) WHERE ("applied");
