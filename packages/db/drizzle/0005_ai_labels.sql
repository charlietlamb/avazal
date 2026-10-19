CREATE TABLE "ai_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"labels_seeded_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "smart_labels" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "smart_label_assignments" (
	"message_id" text NOT NULL,
	"label_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"probability" real NOT NULL,
	"assigned_at" timestamp with time zone NOT NULL,
	CONSTRAINT "smart_label_assignments_message_id_label_id_pk" PRIMARY KEY("message_id","label_id")
);
--> statement-breakpoint
CREATE TABLE "smart_label_overrides" (
	"label_id" text NOT NULL,
	"account_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"sender_email" text NOT NULL,
	"mode" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "smart_label_overrides_label_id_account_id_sender_email_pk" PRIMARY KEY("label_id","account_id","sender_email")
);
--> statement-breakpoint
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_labels" ADD CONSTRAINT "smart_labels_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_labels" ADD CONSTRAINT "smart_labels_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_label_assignments" ADD CONSTRAINT "smart_label_assignments_message_fk" FOREIGN KEY ("message_id","organization_id") REFERENCES "public"."mail_messages"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_label_assignments" ADD CONSTRAINT "smart_label_assignments_label_fk" FOREIGN KEY ("label_id") REFERENCES "public"."smart_labels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_label_overrides" ADD CONSTRAINT "smart_label_overrides_label_fk" FOREIGN KEY ("label_id") REFERENCES "public"."smart_labels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_label_overrides" ADD CONSTRAINT "smart_label_overrides_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "smart_labels_user_name_idx" ON "smart_labels" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE INDEX "smart_label_assignments_label_idx" ON "smart_label_assignments" USING btree ("label_id");