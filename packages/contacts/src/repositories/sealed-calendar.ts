import { orgScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { calendarCalendar, calendarEvent } from "@avazal/db/schema";
import { Attendee } from "@avazal/schema/calendar";
import { Schema } from "effect";

export const CalendarCalendars = sealedTable(calendarCalendar, {
  scope: ["organizationId", orgScope],
  rowId: ["accountId", "googleId"],
  cells: { summary: Schema.String },
});

export const CalendarEventsTable = sealedTable(calendarEvent, {
  scope: ["organizationId", orgScope],
  rowId: ["calendarId", "googleId"],
  cells: {
    title: Schema.String,
    attendees: Schema.Array(Attendee),
    organizer: Schema.NullOr(Schema.String),
    meetingLink: Schema.NullOr(Schema.String),
    description: Schema.NullOr(Schema.String),
  },
});
