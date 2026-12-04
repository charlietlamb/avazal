CREATE SEQUENCE "ledger"."seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "ledger"."batches" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"source_id" text NOT NULL,
	"kind" text NOT NULL,
	"mapping_version" text NOT NULL,
	"generation" integer,
	"supersedes" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "batches_org_id_id_pk" PRIMARY KEY("org_id","id"),
	CONSTRAINT "batches_kind_check" CHECK ("ledger"."batches"."kind" in ('backfill', 'replay'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."current_versions" (
	"org_id" text NOT NULL,
	"logical_id" text NOT NULL,
	"event_id" text NOT NULL,
	"seq" bigint NOT NULL,
	"until_seq" bigint,
	CONSTRAINT "current_versions_org_id_logical_id_seq_pk" PRIMARY KEY("org_id","logical_id","seq"),
	CONSTRAINT "current_versions_range_check" CHECK ("ledger"."current_versions"."until_seq" is null or "ledger"."current_versions"."until_seq" > "ledger"."current_versions"."seq")
);
--> statement-breakpoint
CREATE TABLE "ledger"."dedupe" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"key" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "dedupe_org_id_source_id_key_pk" PRIMARY KEY("org_id","source_id","key")
);
--> statement-breakpoint
CREATE TABLE "ledger"."deliveries" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"source_id" text NOT NULL,
	"batch_id" text,
	"key_scope" text NOT NULL,
	"generation" integer,
	"payload" "bytea",
	"reason" text,
	"received_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "deliveries_org_id_id_pk" PRIMARY KEY("org_id","id"),
	CONSTRAINT "deliveries_state_check" CHECK ("ledger"."deliveries"."state" in ('pending', 'leased', 'done', 'held', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."delivery_events" (
	"org_id" text NOT NULL,
	"delivery_id" text NOT NULL,
	"slot" text NOT NULL,
	"logical_id" text NOT NULL,
	CONSTRAINT "delivery_events_org_id_delivery_id_slot_pk" PRIMARY KEY("org_id","delivery_id","slot")
);
--> statement-breakpoint
CREATE TABLE "ledger"."edges" (
	"org_id" text NOT NULL,
	"key" "bytea" NOT NULL,
	"from_ref" text NOT NULL,
	"to_ref" text NOT NULL,
	"rel" text NOT NULL,
	"rel_class" text NOT NULL,
	"tier" text NOT NULL,
	"confidence" real,
	"origin" text NOT NULL,
	"basis" text NOT NULL,
	"event_id" text,
	"seq" bigint NOT NULL,
	"until_seq" bigint,
	CONSTRAINT "edges_org_id_key_seq_pk" PRIMARY KEY("org_id","key","seq"),
	CONSTRAINT "edges_range_check" CHECK ("ledger"."edges"."until_seq" is null or "ledger"."edges"."until_seq" > "ledger"."edges"."seq"),
	CONSTRAINT "edges_rel_class_check" CHECK ("ledger"."edges"."rel_class" in ('cluster', 'shared', 'context')),
	CONSTRAINT "edges_tier_check" CHECK ("ledger"."edges"."tier" in ('verified', 'asserted', 'extracted', 'auto', 'inferred', 'confirmed', 'rejected')),
	CONSTRAINT "edges_origin_check" CHECK ("ledger"."edges"."origin" in ('envelope', 'log')),
	CONSTRAINT "edges_confidence_check" CHECK ("ledger"."edges"."confidence" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "ledger"."erasures" (
	"org_id" text NOT NULL,
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"generation" integer NOT NULL,
	"source_id" text NOT NULL,
	"erased_at" timestamp with time zone NOT NULL,
	CONSTRAINT "erasures_org_id_scope_key_generation_pk" PRIMARY KEY("org_id","scope","key","generation"),
	CONSTRAINT "erasures_scope_check" CHECK ("ledger"."erasures"."scope" in ('message', 'channel', 'source'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."events" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"seq" bigint DEFAULT nextval('ledger.seq') NOT NULL,
	"logical_id" text NOT NULL,
	"version_hash" "bytea" NOT NULL,
	"source_id" text NOT NULL,
	"key_scope" text NOT NULL,
	"type" text NOT NULL,
	"subject" text NOT NULL,
	"actor" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"time_source" text NOT NULL,
	"body" "bytea" NOT NULL,
	"search_terms" "int4"[] DEFAULT '{}'::int4[] NOT NULL,
	CONSTRAINT "events_org_id_id_pk" PRIMARY KEY("org_id","id"),
	CONSTRAINT "events_version_key" UNIQUE("org_id","logical_id","version_hash"),
	CONSTRAINT "events_seq_key" UNIQUE("org_id","seq"),
	CONSTRAINT "events_time_source_check" CHECK ("ledger"."events"."time_source" in ('occurred', 'received'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."identities" (
	"org_id" text NOT NULL,
	"actor" text NOT NULL,
	"person_id" text NOT NULL,
	"tier" text NOT NULL,
	"confidence" real NOT NULL,
	"applied" boolean NOT NULL,
	"seq" bigint NOT NULL,
	"until_seq" bigint,
	CONSTRAINT "identities_org_id_actor_person_id_seq_pk" PRIMARY KEY("org_id","actor","person_id","seq"),
	CONSTRAINT "identities_range_check" CHECK ("ledger"."identities"."until_seq" is null or "ledger"."identities"."until_seq" > "ledger"."identities"."seq"),
	CONSTRAINT "identities_tier_check" CHECK ("ledger"."identities"."tier" in ('verified', 'inferred', 'confirmed', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."identity_log" (
	"org_id" text NOT NULL,
	"seq" bigint DEFAULT nextval('ledger.seq') NOT NULL,
	"actor" text NOT NULL,
	"person_id" text NOT NULL,
	"op" text NOT NULL,
	"tier" text NOT NULL,
	"confidence" real NOT NULL,
	"method" text NOT NULL,
	"decided_by" text,
	CONSTRAINT "identity_log_org_id_seq_pk" PRIMARY KEY("org_id","seq"),
	CONSTRAINT "identity_log_op_check" CHECK ("ledger"."identity_log"."op" in ('assert', 'retract')),
	CONSTRAINT "identity_log_tier_check" CHECK ("ledger"."identity_log"."tier" in ('verified', 'inferred', 'confirmed', 'rejected')),
	CONSTRAINT "identity_log_confidence_check" CHECK ("ledger"."identity_log"."confidence" between 0 and 1),
	CONSTRAINT "identity_log_decided_by_check" CHECK (("ledger"."identity_log"."tier" in ('confirmed', 'rejected')) = ("ledger"."identity_log"."decided_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "ledger"."keys" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"hash" "bytea" NOT NULL,
	"scopes" text[] NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "keys_org_id_id_pk" PRIMARY KEY("org_id","id"),
	CONSTRAINT "keys_hash_key" UNIQUE("hash"),
	CONSTRAINT "keys_kind_check" CHECK ("ledger"."keys"."kind" in ('api', 'run'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."link_jobs" (
	"org_id" text NOT NULL,
	"root" text NOT NULL,
	"linker_version" text NOT NULL,
	"reason" text,
	"due_at" timestamp with time zone NOT NULL,
	"done_seq" bigint,
	"state" text DEFAULT 'pending' NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "link_jobs_org_id_root_linker_version_pk" PRIMARY KEY("org_id","root","linker_version"),
	CONSTRAINT "link_jobs_state_check" CHECK ("ledger"."link_jobs"."state" in ('pending', 'leased', 'done', 'skipped', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."link_log" (
	"org_id" text NOT NULL,
	"seq" bigint DEFAULT nextval('ledger.seq') NOT NULL,
	"key" "bytea" NOT NULL,
	"op" text NOT NULL,
	"from_ref" text NOT NULL,
	"to_ref" text NOT NULL,
	"rel" text NOT NULL,
	"tier" text NOT NULL,
	"confidence" real NOT NULL,
	"method" text NOT NULL,
	"linker_version" varchar(40) NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"evidence_hash" "bytea" NOT NULL,
	"decided_by" text,
	CONSTRAINT "link_log_org_id_seq_pk" PRIMARY KEY("org_id","seq"),
	CONSTRAINT "link_log_op_check" CHECK ("ledger"."link_log"."op" in ('assert', 'retract')),
	CONSTRAINT "link_log_tier_check" CHECK ("ledger"."link_log"."tier" in ('extracted', 'auto', 'inferred', 'confirmed', 'rejected')),
	CONSTRAINT "link_log_confidence_check" CHECK ("ledger"."link_log"."confidence" between 0 and 1),
	CONSTRAINT "link_log_evidence_check" CHECK (jsonb_typeof("ledger"."link_log"."evidence") = 'array' and jsonb_array_length("ledger"."link_log"."evidence") <= 20 and not jsonb_path_exists("ledger"."link_log"."evidence", '$[*].type() ? (@ != "object")') and not jsonb_path_exists("ledger"."link_log"."evidence", '$[*] ? (!(@.eventId.type() == "string" && @.eventId like_regex "^evt_[0-9a-z]{26}$") || (exists(@.field) && !(@.field.type() == "string" && (@.field == "title" || @.field == "text"))) || (exists(@.span) && !(@.span.type() == "object" && @.span.start.type() == "number" && @.span.start >= 0 && @.span.start.floor() == @.span.start && @.span.end.type() == "number" && @.span.end >= 0 && @.span.end.floor() == @.span.end && @.span.end > @.span.start && @.span.end - @.span.start <= 200)))') and not jsonb_path_exists("ledger"."link_log"."evidence", '$[*].keyvalue() ? (!(@.key == "eventId" || @.key == "field" || @.key == "span"))') and not jsonb_path_exists("ledger"."link_log"."evidence", '$[*].span.keyvalue() ? (!(@.key == "start" || @.key == "end"))')),
	CONSTRAINT "link_log_decided_by_check" CHECK (("ledger"."link_log"."tier" in ('confirmed', 'rejected')) = ("ledger"."link_log"."decided_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "ledger"."match_queue" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "match_queue_org_id_event_id_pk" PRIMARY KEY("org_id","event_id"),
	CONSTRAINT "match_queue_state_check" CHECK ("ledger"."match_queue"."state" in ('pending', 'leased', 'done', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."source_targets" (
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"target" text NOT NULL,
	"state" text NOT NULL,
	"backfill_days" integer DEFAULT 7 NOT NULL,
	"backfill_batch_id" text,
	"generation" integer DEFAULT 1 NOT NULL,
	"chosen_by" text NOT NULL,
	"chosen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "source_targets_org_id_source_id_target_pk" PRIMARY KEY("org_id","source_id","target"),
	CONSTRAINT "source_targets_state_check" CHECK ("ledger"."source_targets"."state" in ('recording', 'paused', 'removed', 'stopped'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."sources" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"kind" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"generation" integer DEFAULT 1 NOT NULL,
	"granted_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sources_org_id_id_pk" PRIMARY KEY("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "ledger"."usage" (
	"org_id" text NOT NULL,
	"day" date NOT NULL,
	"meter" text NOT NULL,
	"quantity" bigint DEFAULT 0 NOT NULL,
	"reserved_usd" numeric(14, 6) DEFAULT '0' NOT NULL,
	"spent_usd" numeric(14, 6) DEFAULT '0' NOT NULL,
	"cap" numeric,
	"safeguard_usd" numeric(14, 6),
	CONSTRAINT "usage_org_id_day_meter_pk" PRIMARY KEY("org_id","day","meter"),
	CONSTRAINT "usage_meter_check" CHECK ("ledger"."usage"."meter" in ('events', 'bytes', 'runs', 'fit', 'links'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."version_backing" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"delivery_id" text NOT NULL,
	CONSTRAINT "version_backing_org_id_event_id_delivery_id_pk" PRIMARY KEY("org_id","event_id","delivery_id")
);
--> statement-breakpoint
CREATE TABLE "ledger"."version_log" (
	"org_id" text NOT NULL,
	"seq" bigint DEFAULT nextval('ledger.seq') NOT NULL,
	"logical_id" text NOT NULL,
	"event_id" text,
	"change" text NOT NULL,
	CONSTRAINT "version_log_org_id_seq_pk" PRIMARY KEY("org_id","seq"),
	CONSTRAINT "version_log_change_check" CHECK ("ledger"."version_log"."change" in ('append', 'replay', 'quarantine', 'reactivate'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."watermarks" (
	"org_id" text PRIMARY KEY NOT NULL,
	"seq" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger"."wipe_jobs" (
	"org_id" text NOT NULL,
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"generation" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"done_at" timestamp with time zone,
	"state" text DEFAULT 'pending' NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "wipe_jobs_org_id_scope_key_generation_pk" PRIMARY KEY("org_id","scope","key","generation"),
	CONSTRAINT "wipe_jobs_state_check" CHECK ("ledger"."wipe_jobs"."state" in ('pending', 'leased', 'done', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."work_items" (
	"org_id" text NOT NULL,
	"id" text NOT NULL,
	"state" text NOT NULL,
	"anchor" text NOT NULL,
	"merged_into" text,
	"opened_at" timestamp with time zone NOT NULL,
	"last_at" timestamp with time zone NOT NULL,
	"seq" bigint NOT NULL,
	CONSTRAINT "work_items_org_id_id_pk" PRIMARY KEY("org_id","id"),
	CONSTRAINT "work_items_state_check" CHECK ("ledger"."work_items"."state" in ('open', 'closed', 'merged'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."work_members" (
	"org_id" text NOT NULL,
	"subject" text NOT NULL,
	"work_id" text NOT NULL,
	"kind" text NOT NULL,
	"via_key" "bytea",
	"confidence" real,
	"seq" bigint NOT NULL,
	"until_seq" bigint,
	CONSTRAINT "work_members_org_id_subject_work_id_seq_pk" PRIMARY KEY("org_id","subject","work_id","seq"),
	CONSTRAINT "work_members_range_check" CHECK ("ledger"."work_members"."until_seq" is null or "ledger"."work_members"."until_seq" > "ledger"."work_members"."seq"),
	CONSTRAINT "work_members_kind_check" CHECK ("ledger"."work_members"."kind" in ('part_of', 'touches', 'auto'))
);
--> statement-breakpoint
ALTER TABLE "ledger"."batches" ADD CONSTRAINT "batches_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."deliveries" ADD CONSTRAINT "deliveries_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."events" ADD CONSTRAINT "events_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."source_targets" ADD CONSTRAINT "source_targets_source_fk" FOREIGN KEY ("org_id","source_id") REFERENCES "ledger"."sources"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."wipe_jobs" ADD CONSTRAINT "wipe_jobs_erasure_fk" FOREIGN KEY ("org_id","scope","key","generation") REFERENCES "ledger"."erasures"("org_id","scope","key","generation") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "current_versions_current_idx" ON "ledger"."current_versions" USING btree ("org_id","logical_id") WHERE "ledger"."current_versions"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "current_versions_event_idx" ON "ledger"."current_versions" USING btree ("org_id","event_id","seq");--> statement-breakpoint
CREATE INDEX "dedupe_seen_idx" ON "ledger"."dedupe" USING btree ("seen_at");--> statement-breakpoint
CREATE INDEX "deliveries_pending_idx" ON "ledger"."deliveries" USING btree ("received_at") WHERE "ledger"."deliveries"."state" = 'pending';--> statement-breakpoint
CREATE INDEX "deliveries_source_idx" ON "ledger"."deliveries" USING btree ("org_id","source_id","received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "edges_current_idx" ON "ledger"."edges" USING btree ("org_id","key") WHERE "ledger"."edges"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "edges_from_idx" ON "ledger"."edges" USING btree ("org_id","from_ref") WHERE "ledger"."edges"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "edges_to_idx" ON "ledger"."edges" USING btree ("org_id","to_ref") WHERE "ledger"."edges"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "edges_from_closed_idx" ON "ledger"."edges" USING btree ("org_id","from_ref","seq") WHERE "ledger"."edges"."until_seq" is not null;--> statement-breakpoint
CREATE INDEX "edges_to_closed_idx" ON "ledger"."edges" USING btree ("org_id","to_ref","seq") WHERE "ledger"."edges"."until_seq" is not null;--> statement-breakpoint
CREATE INDEX "events_actor_idx" ON "ledger"."events" USING btree ("org_id","actor","occurred_at","id") WHERE "ledger"."events"."actor" is not null;--> statement-breakpoint
CREATE INDEX "events_type_idx" ON "ledger"."events" USING btree ("org_id","type" text_pattern_ops,"occurred_at","id");--> statement-breakpoint
CREATE INDEX "events_time_idx" ON "ledger"."events" USING btree ("org_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "events_subject_idx" ON "ledger"."events" USING btree ("org_id","subject","occurred_at","id");--> statement-breakpoint
CREATE INDEX "events_search_idx" ON "ledger"."events" USING gin ("search_terms");--> statement-breakpoint
CREATE UNIQUE INDEX "identities_current_idx" ON "ledger"."identities" USING btree ("org_id","actor","person_id") WHERE "ledger"."identities"."until_seq" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "identities_applied_idx" ON "ledger"."identities" USING btree ("org_id","actor") WHERE "ledger"."identities"."applied" and "ledger"."identities"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "identities_person_idx" ON "ledger"."identities" USING btree ("org_id","person_id","actor") WHERE "ledger"."identities"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "identity_log_actor_idx" ON "ledger"."identity_log" USING btree ("org_id","actor","seq");--> statement-breakpoint
CREATE INDEX "keys_creator_idx" ON "ledger"."keys" USING btree ("org_id","created_by");--> statement-breakpoint
CREATE INDEX "link_jobs_due_idx" ON "ledger"."link_jobs" USING btree ("due_at") WHERE "ledger"."link_jobs"."state" = 'pending';--> statement-breakpoint
CREATE INDEX "link_log_key_idx" ON "ledger"."link_log" USING btree ("org_id","key","seq" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "match_queue_due_idx" ON "ledger"."match_queue" USING btree ("due_at") WHERE "ledger"."match_queue"."state" = 'pending';--> statement-breakpoint
CREATE INDEX "version_log_logical_idx" ON "ledger"."version_log" USING btree ("org_id","logical_id","seq");--> statement-breakpoint
CREATE INDEX "wipe_jobs_pending_idx" ON "ledger"."wipe_jobs" USING btree ("created_at") WHERE "ledger"."wipe_jobs"."state" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "work_members_part_of_idx" ON "ledger"."work_members" USING btree ("org_id","subject") WHERE "ledger"."work_members"."kind" = 'part_of' and "ledger"."work_members"."until_seq" is null;--> statement-breakpoint
CREATE INDEX "work_members_work_idx" ON "ledger"."work_members" USING btree ("org_id","work_id","subject");