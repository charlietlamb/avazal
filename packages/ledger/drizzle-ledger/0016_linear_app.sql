CREATE TABLE "ledger"."linear_installs" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"name" text NOT NULL,
	"url_key" text NOT NULL,
	"state" text NOT NULL,
	CONSTRAINT "linear_install_state_check" CHECK ("ledger"."linear_installs"."state" in ('active', 'disconnected', 'revoked'))
);
--> statement-breakpoint
ALTER TABLE "ledger"."linear_installs" ADD CONSTRAINT "linear_installs_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "linear_installs_org_idx" ON "ledger"."linear_installs" USING btree ("org_id");