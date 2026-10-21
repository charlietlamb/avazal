CREATE TABLE "contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text,
	"company" text,
	"internal" boolean DEFAULT false NOT NULL,
	"first_seen_at" timestamp with time zone,
	"last_emailed_at" timestamp with time zone,
	"last_met_at" timestamp with time zone,
	"next_meeting_at" timestamp with time zone,
	"thread_count" integer DEFAULT 0 NOT NULL,
	"typical_reply_hours" real,
	"strength" text DEFAULT 'none' NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"name_override" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact_emails" (
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"address" text NOT NULL,
	"contact_id" text NOT NULL,
	CONSTRAINT "contact_emails_organization_id_user_id_address_pk" PRIMARY KEY("organization_id","user_id","address")
);
--> statement-breakpoint
CREATE TABLE "contact_interactions" (
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"address" text NOT NULL,
	"kind" text NOT NULL,
	"source_id" text NOT NULL,
	"thread_id" text,
	"at" timestamp with time zone NOT NULL,
	"latency_minutes" integer,
	"display_name" text,
	"bulk" boolean DEFAULT false NOT NULL,
	CONSTRAINT "contact_interactions_organization_id_user_id_source_id_kind_address_pk" PRIMARY KEY("organization_id","user_id","source_id","kind","address")
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_emails" ADD CONSTRAINT "contact_emails_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_interactions" ADD CONSTRAINT "contact_interactions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contacts_owner_idx" ON "contacts" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "contact_interactions_address_idx" ON "contact_interactions" USING btree ("organization_id","user_id","address");