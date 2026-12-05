CREATE TABLE "ledger"."linear_teams" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"team_id" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"issue_count" integer NOT NULL,
	CONSTRAINT "linear_teams_org_id_source_id_team_id_pk" PRIMARY KEY("org_id","source_id","team_id")
);
--> statement-breakpoint
ALTER TABLE "ledger"."linear_teams" ADD CONSTRAINT "linear_teams_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "linear_teams_key_idx" ON "ledger"."linear_teams" USING btree ("org_id","source_id","key");