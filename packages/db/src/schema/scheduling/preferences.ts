import {
  HoldVisibility,
  type WeeklyRange,
} from "@avazal/schema/calendar/scheduling";
import { integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, oneOf } from "../columns";

export const schedulingPreferences = pgTable(
  "scheduling_preferences",
  {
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
    holds: text("holds").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    oneOf(
      "scheduling_preferences_holds_check",
      table.holds,
      HoldVisibility.literals
    ),
  ]
);
