ALTER TABLE "ledger"."actor_profiles" ADD COLUMN "team" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "ledger"."actor_profiles" SET "checked_at" = 'epoch' WHERE "actor" ~ '^(slack|github):user:';
