DROP TABLE "maintenance_runs";--> statement-breakpoint
ALTER TABLE "calendar_events" DROP CONSTRAINT "calendar_events_kind_check";--> statement-breakpoint
ALTER TABLE "calendar_events" DROP CONSTRAINT "calendar_events_hold_id_calendar_holds_id_fk";--> statement-breakpoint
DROP INDEX "calendar_events_hold_idx";--> statement-breakpoint
ALTER TABLE "calendar_events" DROP COLUMN "hold_id";--> statement-breakpoint
DROP TABLE "calendar_holds";--> statement-breakpoint
ALTER TABLE "scheduling_preferences" DROP CONSTRAINT "scheduling_preferences_holds_check";--> statement-breakpoint
ALTER TABLE "scheduling_preferences" DROP COLUMN "holds";--> statement-breakpoint
UPDATE "calendar_events" SET "kind" = 'default' WHERE "kind" = 'avazalHold';--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_kind_check" CHECK ("calendar_events"."kind" in ('default', 'focusTime', 'outOfOffice', 'workingLocation'));
