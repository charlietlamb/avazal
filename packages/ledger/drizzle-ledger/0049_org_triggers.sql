ALTER TABLE "ledger"."source_targets" ADD COLUMN "via" text DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."triggers" ADD COLUMN "scope" text DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."source_targets" ADD CONSTRAINT "source_targets_via_check" CHECK ("ledger"."source_targets"."via" in ('personal', 'organization'));--> statement-breakpoint
ALTER TABLE "ledger"."triggers" ADD CONSTRAINT "triggers_scope_check" CHECK ("ledger"."triggers"."scope" in ('personal', 'organization'));