CREATE TABLE "ambient_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"run_id" text,
	"step_key" text NOT NULL,
	"actor_id" text NOT NULL,
	"recipient_id" text,
	"effect" jsonb NOT NULL,
	"subject_key" text NOT NULL,
	"target_ref" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" text,
	CONSTRAINT "ambient_receipts_step_unique" UNIQUE("organization_id","step_key")
);
--> statement-breakpoint
CREATE TABLE "brain_links" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"from_key" text NOT NULL,
	"to_key" text NOT NULL,
	"from_ref" jsonb NOT NULL,
	"to_ref" jsonb NOT NULL,
	"kind" text NOT NULL,
	"basis" text NOT NULL,
	"confidence" real,
	"policy_version" integer NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" text,
	CONSTRAINT "brain_links_pair_unique" UNIQUE("organization_id","from_key","to_key","kind"),
	CONSTRAINT "brain_links_kind_check" CHECK ("brain_links"."kind" in ('about', 'duplicate', 'answers', 'waiting_on')),
	CONSTRAINT "brain_links_basis_check" CHECK ("brain_links"."basis" in ('url', 'issue_key', 'quote', 'reply', 'task', 'sender_subject', 'model', 'agent'))
);
--> statement-breakpoint
ALTER TABLE "ambient_receipts" ADD CONSTRAINT "ambient_receipts_organization_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brain_links" ADD CONSTRAINT "brain_links_organization_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ambient_receipts_subject_idx" ON "ambient_receipts" USING btree ("organization_id","subject_key");--> statement-breakpoint
CREATE INDEX "ambient_receipts_recipient_idx" ON "ambient_receipts" USING btree ("recipient_id","created_at");--> statement-breakpoint
CREATE INDEX "brain_links_to_idx" ON "brain_links" USING btree ("organization_id","to_key");