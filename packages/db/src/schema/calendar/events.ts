import {
  Availability,
  EventKind,
  EventStatus,
  type EventTime,
} from "@avazal/schema/calendar/calendar";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant, oneOf, organizationId } from "../columns";
import { sealed } from "../crypto/columns";
import { calendarHold } from "../scheduling/holds";
import { calendarCalendar } from "./calendars";

type TimeKind = EventTime["_tag"];

export const calendarEvent = pgTable(
  "calendar_events",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    calendarId: text("calendar_id").notNull(),
    googleId: text("google_id").notNull(),
    etag: text("etag"),
    timeKind: text("time_kind").$type<TimeKind>().notNull(),
    startsAt: instant("starts_at"),
    endsAt: instant("ends_at"),
    timeZone: text("time_zone"),
    startDate: date("start_date", { mode: "string" }),
    endDate: date("end_date", { mode: "string" }),
    kind: text("kind").$type<EventKind>().notNull(),
    availability: text("availability").$type<Availability>().notNull(),
    status: text("status").$type<EventStatus>().notNull(),
    title: sealed("title").notNull(),
    attendees: sealed("attendees").notNull(),
    organizer: sealed("organizer"),
    private: boolean("private").notNull().default(false),
    holdId: text("hold_id").references(() => calendarHold.id, {
      onDelete: "set null",
    }),
    recurringEventId: text("recurring_event_id"),
    meetingLink: sealed("meeting_link"),
    description: sealed("description"),
    remoteUpdatedAt: instant("remote_updated_at"),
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
    index("calendar_events_account_all_day_idx")
      .on(table.accountId, table.startDate)
      .where(sql`${table.timeKind} = 'AllDay'`),
    index("calendar_events_hold_idx").on(table.holdId),
    check(
      "calendar_events_time_check",
      sql`(${table.timeKind} = 'Timed' and ${table.startsAt} is not null and ${table.endsAt} is not null and ${table.startDate} is null and ${table.endDate} is null) or (${table.timeKind} = 'AllDay' and ${table.startDate} is not null and ${table.endDate} is not null and ${table.startsAt} is null and ${table.endsAt} is null)`
    ),
    oneOf("calendar_events_kind_check", table.kind, EventKind.literals),
    oneOf(
      "calendar_events_availability_check",
      table.availability,
      Availability.literals
    ),
    oneOf("calendar_events_status_check", table.status, EventStatus.literals),
  ]
);
