ALTER TABLE "triggers" ADD COLUMN "sensitivity" text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "trigger_matches" ADD COLUMN "sensitivity" text;--> statement-breakpoint
ALTER TABLE "trigger_matches" ADD COLUMN "type_p" real;--> statement-breakpoint
ALTER TABLE "trigger_matches" ADD COLUMN "about_p" real;--> statement-breakpoint
ALTER TABLE "triggers" ADD CONSTRAINT "triggers_sensitivity_check" CHECK ("triggers"."sensitivity" in ('strict', 'standard', 'relaxed'));--> statement-breakpoint
ALTER TABLE "trigger_matches" ADD CONSTRAINT "trigger_matches_sensitivity_check" CHECK ("trigger_matches"."sensitivity" in ('strict', 'standard', 'relaxed'));