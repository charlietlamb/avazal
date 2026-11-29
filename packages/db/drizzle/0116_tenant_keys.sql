ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_id_org_key" UNIQUE("id","organization_id");--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_id_org_key" UNIQUE("id","organization_id");--> statement-breakpoint
ALTER TABLE "mail_threads" ADD CONSTRAINT "mail_threads_id_org_key" UNIQUE("id","organization_id");