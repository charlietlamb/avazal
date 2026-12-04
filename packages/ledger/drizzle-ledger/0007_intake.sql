ALTER TABLE "ledger"."batches" ADD COLUMN "mapping" jsonb;--> statement-breakpoint
ALTER TABLE "ledger"."dedupe" ADD COLUMN "delivery_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."deliveries" ADD COLUMN "replay_of" text;--> statement-breakpoint
ALTER TABLE "ledger"."deliveries" ADD COLUMN "event_ids" text[];--> statement-breakpoint
ALTER TABLE "ledger"."sources" ADD COLUMN "name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."sources" ADD COLUMN "secrets" "bytea";--> statement-breakpoint
ALTER TABLE "ledger"."sources" ADD COLUMN "mapping" jsonb;--> statement-breakpoint
ALTER TABLE "ledger"."sources" ADD COLUMN "created_by" text NOT NULL;--> statement-breakpoint
CREATE INDEX "sources_id_idx" ON "ledger"."sources" USING btree ("id");--> statement-breakpoint
CREATE INDEX "sources_creator_idx" ON "ledger"."sources" USING btree ("org_id","created_by","created_at");