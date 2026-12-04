DROP INDEX "ledger"."edges_current_idx";--> statement-breakpoint
CREATE INDEX "link_log_pair_idx" ON "ledger"."link_log" USING btree ("org_id","from_ref","to_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "edges_current_idx" ON "ledger"."edges" USING btree ("org_id","key","origin") WHERE "ledger"."edges"."until_seq" is null;