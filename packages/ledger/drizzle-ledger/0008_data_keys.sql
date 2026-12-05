CREATE TABLE "ledger"."data_keys" (
	"id" uuid PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"version" integer NOT NULL,
	"wrapped_key" "bytea",
	"kms_key_id" text NOT NULL,
	"seals_reserved" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"retired_at" timestamp with time zone,
	"destroyed_at" timestamp with time zone,
	CONSTRAINT "data_keys_scope_version_key" UNIQUE("scope","version")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "data_keys_current_idx" ON "ledger"."data_keys" USING btree ("scope") WHERE "ledger"."data_keys"."retired_at" is null and "ledger"."data_keys"."destroyed_at" is null;--> statement-breakpoint
CREATE INDEX "data_keys_retired_idx" ON "ledger"."data_keys" USING btree ("retired_at") WHERE "ledger"."data_keys"."retired_at" is not null and "ledger"."data_keys"."destroyed_at" is null;