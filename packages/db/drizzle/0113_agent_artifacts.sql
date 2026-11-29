CREATE TABLE "agent_artifacts" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"run_id" text NOT NULL,
	"conversation_id" text,
	"thread_root_id" text,
	"kind" text NOT NULL,
	"title" "bytea" NOT NULL,
	"items" "bytea" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_artifacts_kind_check" CHECK ("agent_artifacts"."kind" in ('page', 'images', 'report', 'file'))
);
--> statement-breakpoint
ALTER TABLE "chat_files" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agent_artifacts" ADD CONSTRAINT "agent_artifacts_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_artifacts_run_idx" ON "agent_artifacts" USING btree ("run_id","created_at");