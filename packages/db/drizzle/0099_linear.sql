CREATE TABLE "linear_connect_intent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "linear_connection" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"linear_organization_id" text NOT NULL,
	"name" text NOT NULL,
	"url_key" text NOT NULL,
	"access_token" "bytea" NOT NULL,
	"refresh_token" "bytea" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"connected_by" text NOT NULL,
	"connected_at" timestamp with time zone NOT NULL,
	CONSTRAINT "linear_connection_linear_organization_id_unique" UNIQUE("linear_organization_id")
);
--> statement-breakpoint
CREATE TABLE "linear_delivery" (
	"id" uuid PRIMARY KEY NOT NULL,
	"linear_organization_id" text NOT NULL,
	"type" text NOT NULL,
	"action" text NOT NULL,
	"entity_id" text,
	"issue_id" text,
	"received_at" timestamp with time zone NOT NULL,
	"handled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "linear_connect_intent" ADD CONSTRAINT "linear_connect_intent_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linear_connect_intent" ADD CONSTRAINT "linear_connect_intent_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linear_connect_intent" ADD CONSTRAINT "linear_connect_intent_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linear_connection" ADD CONSTRAINT "linear_connection_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linear_connection" ADD CONSTRAINT "linear_connection_connected_by_user_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "linear_delivery_pending_idx" ON "linear_delivery" USING btree ("handled_at","received_at");