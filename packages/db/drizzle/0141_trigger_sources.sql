ALTER TABLE "triggers" DROP CONSTRAINT "triggers_kind_check";--> statement-breakpoint
DROP INDEX "triggers_due_idx";--> statement-breakpoint
ALTER TABLE "triggers" ALTER COLUMN "kind" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "sources" text[] DEFAULT array['message']::text[] NOT NULL;--> statement-breakpoint
UPDATE "triggers" SET "sources" = array["kind"]::text[] WHERE "kind" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "events" jsonb;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "github" jsonb;--> statement-breakpoint
ALTER TABLE "triggers" ADD COLUMN "fits_prompt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "triggers_sources_idx" ON "triggers" USING gin ("sources");--> statement-breakpoint
CREATE INDEX "triggers_due_idx" ON "triggers" USING btree ("next_run_at") WHERE "triggers"."enabled" and 'schedule' = any("triggers"."sources");--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_sources_check" CHECK (cardinality("triggers"."sources") > 0 and "triggers"."sources" <@ array['message', 'schedule', 'github']::text[]);