CREATE TABLE "calendar_calendars" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"account_id" text NOT NULL,
	"google_id" text NOT NULL,
	"summary" text NOT NULL,
	"primary" boolean DEFAULT false NOT NULL,
	"selected" boolean DEFAULT true NOT NULL,
	"color" text,
	"time_zone" text NOT NULL,
	"channel_id" text,
	"channel_resource_id" text,
	"channel_token_hash" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "calendar_calendars_account_google_key" UNIQUE("account_id","google_id")
);
--> statement-breakpoint
CREATE TABLE "calendar_events" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"account_id" text NOT NULL,
	"calendar_id" text NOT NULL,
	"google_id" text NOT NULL,
	"etag" text,
	"time_kind" text NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"time_zone" text,
	"start_date" date,
	"end_date" date,
	"kind" text NOT NULL,
	"availability" text NOT NULL,
	"status" text NOT NULL,
	"title" text NOT NULL,
	"attendees" jsonb NOT NULL,
	"organizer" text,
	"hold_id" text,
	"recurring_event_id" text,
	"meeting_link" text,
	"updated" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "calendar_calendars" ADD CONSTRAINT "calendar_calendars_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."mail_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_calendar_fk" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendar_calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_calendars_channel_idx" ON "calendar_calendars" USING btree ("channel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_events_calendar_google_idx" ON "calendar_events" USING btree ("calendar_id","google_id");--> statement-breakpoint
CREATE INDEX "calendar_events_account_starts_idx" ON "calendar_events" USING btree ("account_id","starts_at");