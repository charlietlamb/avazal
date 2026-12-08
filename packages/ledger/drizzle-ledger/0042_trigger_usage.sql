CREATE TABLE "ledger"."trigger_usage" (
	"org_id" text NOT NULL,
	"day" date NOT NULL,
	"meter" text NOT NULL,
	"quantity" bigint DEFAULT 0 NOT NULL,
	"reserved_usd" numeric(14, 6) DEFAULT '0' NOT NULL,
	"spent_usd" numeric(14, 6) DEFAULT '0' NOT NULL,
	"safeguard_usd" numeric(14, 6),
	CONSTRAINT "trigger_usage_org_id_day_meter_pk" PRIMARY KEY("org_id","day","meter"),
	CONSTRAINT "trigger_usage_meter_check" CHECK ("ledger"."trigger_usage"."meter" in ('triggers'))
);
