ALTER TABLE "agent_artifacts" ADD COLUMN "owner_id" text;--> statement-breakpoint
ALTER TABLE "agent_artifacts" ADD COLUMN "visibility" text DEFAULT 'org' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_artifacts" ADD CONSTRAINT "agent_artifacts_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifacts" ADD CONSTRAINT "agent_artifacts_visibility_check" CHECK ("agent_artifacts"."visibility" in ('private', 'org'));--> statement-breakpoint
UPDATE "agent_artifacts" SET "owner_id" = "agent_runs"."requester_user_id" FROM "agent_runs" JOIN "user" ON "user"."id" = "agent_runs"."requester_user_id" WHERE "agent_runs"."id" = "agent_artifacts"."run_id";
