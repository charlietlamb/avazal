CREATE TABLE "ledger"."actor_profiles" (
	"org_id" text NOT NULL,
	"actor" text NOT NULL,
	"image" text,
	"photo" text,
	"contact" "bytea" NOT NULL,
	"listed" boolean DEFAULT false NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "actor_profiles_org_id_actor_pk" PRIMARY KEY("org_id","actor")
);
