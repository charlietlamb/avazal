CREATE TABLE "github_merge_fact" (
	"organization_id" text NOT NULL,
	"installation_id" text NOT NULL,
	"repository_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"pull_request_number" bigint NOT NULL,
	"base_ref" text NOT NULL,
	"merge_sha" text NOT NULL,
	"merged_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	CONSTRAINT "github_merge_fact_installation_id_repository_id_pull_request_id_merge_sha_pk" PRIMARY KEY("installation_id","repository_id","pull_request_id","merge_sha")
);
--> statement-breakpoint
ALTER TABLE "github_merge_fact" ADD CONSTRAINT "github_merge_fact_installation_tenant_fk" FOREIGN KEY ("installation_id","organization_id") REFERENCES "public"."github_installation"("id","organization_id") ON DELETE cascade ON UPDATE no action;