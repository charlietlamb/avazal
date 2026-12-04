import { instant } from "@avazal/accounts/tables/columns";
import { user } from "@avazal/accounts/tables/users";
import type { WeeklyRange } from "@avazal/schema/calendar/scheduling";
import { integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";

export const schedulingPreferences = pgTable("scheduling_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timeZone: text("time_zone").notNull(),
  workingHours: jsonb("working_hours")
    .$type<readonly (typeof WeeklyRange.Encoded)[]>()
    .notNull(),
  focusBlocks: jsonb("focus_blocks")
    .$type<readonly (typeof WeeklyRange.Encoded)[]>()
    .notNull(),
  meetingMinutes: integer("meeting_minutes").notNull(),
  bufferMinutes: integer("buffer_minutes").notNull(),
  minimumNoticeMinutes: integer("minimum_notice_minutes").notNull(),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});
