import {
  boolean,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant, organizationId } from "../columns";
import { sealed } from "../crypto/columns";
import { calendarCalendar } from "./calendars";

export const calendarEvent = pgTable(
  "calendar_events",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    calendarId: text("calendar_id").notNull(),
    googleId: text("google_id").notNull(),
    etag: text("etag"),
    timeKind: text("time_kind", { enum: ["Timed", "AllDay"] }).notNull(),
    startsAt: instant("starts_at"),
    endsAt: instant("ends_at"),
    timeZone: text("time_zone"),
    startDate: date("start_date", { mode: "string" }),
    endDate: date("end_date", { mode: "string" }),
    kind: text("kind").notNull(),
    availability: text("availability", { enum: ["busy", "free"] }).notNull(),
    status: text("status").notNull(),
    title: sealed("title").notNull(),
    attendees: sealed("attendees").notNull(),
    organizer: sealed("organizer"),
    private: boolean("private").notNull().default(false),
    holdId: text("hold_id"),
    recurringEventId: text("recurring_event_id"),
    meetingLink: sealed("meeting_link"),
    description: sealed("description"),
    updated: instant("updated"),
  },
  (table) => [
    foreignKey({
      name: "calendar_events_calendar_fk",
      columns: [table.calendarId],
      foreignColumns: [calendarCalendar.id],
    }).onDelete("cascade"),
    uniqueIndex("calendar_events_calendar_google_idx").on(
      table.calendarId,
      table.googleId
    ),
    index("calendar_events_account_starts_idx").on(
      table.accountId,
      table.startsAt
    ),
  ]
);
