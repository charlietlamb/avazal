import { integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant } from "../mail/columns";

interface StoredRange {
  readonly day: string;
  readonly end: number;
  readonly start: number;
}

export const schedulingPreferences = pgTable("scheduling_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timeZone: text("time_zone").notNull(),
  workingHours: jsonb("working_hours")
    .$type<readonly StoredRange[]>()
    .notNull(),
  focusBlocks: jsonb("focus_blocks").$type<readonly StoredRange[]>().notNull(),
  meetingMinutes: integer("meeting_minutes").notNull(),
  bufferMinutes: integer("buffer_minutes").notNull(),
  minimumNoticeMinutes: integer("minimum_notice_minutes").notNull(),
  holds: text("holds").notNull(),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});
