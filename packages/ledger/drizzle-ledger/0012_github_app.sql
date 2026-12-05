CREATE TABLE "ledger"."github_install_intents" (
	"state_hash" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"installation_id" text,
	"verifier" text
);
--> statement-breakpoint
CREATE TABLE "ledger"."github_install_notices" (
	"installation_id" text NOT NULL,
	"digest" text NOT NULL,
	"revision" bigserial NOT NULL,
	CONSTRAINT "github_install_notices_installation_id_digest_pk" PRIMARY KEY("installation_id","digest")
);
--> statement-breakpoint
CREATE TABLE "ledger"."github_installs" (
	"installation_id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"account_id" text NOT NULL,
	"account" text NOT NULL,
	"account_type" text NOT NULL,
	"state" text NOT NULL,
	CONSTRAINT "github_install_state_check" CHECK ("ledger"."github_installs"."state" in ('active', 'disconnected', 'paused', 'revoked'))
);
--> statement-breakpoint
ALTER TABLE "ledger"."github_installs" ADD CONSTRAINT "github_installs_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "github_intents_expiry_idx" ON "ledger"."github_install_intents" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "github_notices_revision_idx" ON "ledger"."github_install_notices" USING btree ("installation_id","revision");--> statement-breakpoint
CREATE INDEX "github_installs_org_idx" ON "ledger"."github_installs" USING btree ("org_id");