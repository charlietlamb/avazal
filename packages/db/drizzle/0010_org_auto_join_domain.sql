ALTER TABLE "organization" ADD COLUMN "auto_join_domain" text;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_auto_join_domain_idx" ON "organization" USING btree ("auto_join_domain");