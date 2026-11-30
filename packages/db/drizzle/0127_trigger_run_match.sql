ALTER TABLE "trigger_skips" DROP CONSTRAINT "trigger_skips_reason_check";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "match" jsonb;--> statement-breakpoint
ALTER TABLE "trigger_skips" ADD COLUMN "would_fire_at" text;--> statement-breakpoint
ALTER TABLE "trigger_skips" ADD CONSTRAINT "trigger_skips_would_fire_at_check" CHECK ("trigger_skips"."would_fire_at" in ('strict', 'standard', 'relaxed'));--> statement-breakpoint
ALTER TABLE "trigger_skips" ADD CONSTRAINT "trigger_skips_reason_check" CHECK ("trigger_skips"."reason" in ('no_owner', 'not_admin', 'unreadable', 'feature_off', 'key_broken', 'daily_limit', 'agent_rejected', 'overlap', 'hourly_limit', 'below_sensitivity'));