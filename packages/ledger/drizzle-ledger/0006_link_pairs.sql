ALTER TABLE "ledger"."edges" DROP CONSTRAINT "edges_range_check";--> statement-breakpoint
CREATE INDEX "edges_rejected_pair_idx" ON "ledger"."edges" USING btree ("org_id","from_ref","to_ref") WHERE "ledger"."edges"."tier" = 'rejected';--> statement-breakpoint
CREATE INDEX "link_log_pair_idx" ON "ledger"."link_log" USING btree ("org_id","from_ref","to_ref");--> statement-breakpoint
ALTER TABLE "ledger"."edges" ADD CONSTRAINT "edges_range_check" CHECK ("ledger"."edges"."until_seq" is null or "ledger"."edges"."until_seq" >= "ledger"."edges"."seq");