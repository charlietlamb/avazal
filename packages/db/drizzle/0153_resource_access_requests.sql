CREATE TABLE "resource_access_requests" (
	"user_id" text NOT NULL,
	"source_object_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "resource_access_requests_user_id_source_object_id_pk" PRIMARY KEY("user_id","source_object_id")
);
--> statement-breakpoint
ALTER TABLE "resource_access_requests" ADD CONSTRAINT "resource_access_requests_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "resource_access_requests" ("user_id", "source_object_id", "created_at")
SELECT "user_id", "source_object_id", min("created_at")
FROM "access_requests"
WHERE char_length("source_object_id") + regexp_count("source_object_id", U&'[\+010000-\+10FFFF]') BETWEEN 1 AND 256
  AND "source_object_id" !~ U&'[\0001-\001F\007F-\009F]'
  AND "source_object_id" = btrim("source_object_id", U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
GROUP BY "user_id", "source_object_id"
ON CONFLICT ("user_id", "source_object_id") DO NOTHING;
