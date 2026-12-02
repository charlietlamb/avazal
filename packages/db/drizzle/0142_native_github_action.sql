CREATE TABLE "native_action_receipts" (
	"organization_id" text NOT NULL,
	"repository_id" bigint NOT NULL,
	"pull_request_id" bigint NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "native_action_receipts_pr_pk" PRIMARY KEY("organization_id","repository_id","pull_request_id"),
	CONSTRAINT "native_action_receipts_outcome_check" CHECK ("native_action_receipts"."outcome" in ('linked'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "native_kind" text;--> statement-breakpoint
ALTER TABLE "native_action_receipts" ADD CONSTRAINT "native_action_receipts_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_native_kind_check" CHECK ("agent_runs"."native_kind" is null or ("agent_runs"."native_kind" = 'github' and "agent_runs"."executor" = 'native'));