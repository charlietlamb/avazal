ALTER TABLE "sender_overrides" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "smart_label_assignments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "smart_label_overrides" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "smart_labels" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "sender_overrides" CASCADE;--> statement-breakpoint
DROP TABLE "smart_label_assignments" CASCADE;--> statement-breakpoint
DROP TABLE "smart_label_overrides" CASCADE;--> statement-breakpoint
DROP TABLE "smart_labels" CASCADE;--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP CONSTRAINT "mail_classifications_source_check";--> statement-breakpoint
DELETE FROM "mail_classifications" WHERE "source" = 'override';--> statement-breakpoint
ALTER TABLE "member_settings" DROP COLUMN "ai_labels_seeded_at";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "labels";--> statement-breakpoint
ALTER TABLE "mail_classifications" ADD CONSTRAINT "mail_classifications_source_check" CHECK ("mail_classifications"."source" in ('rule', 'jev', 'fallback'));