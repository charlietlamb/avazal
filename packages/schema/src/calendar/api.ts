import { Schema } from "effect";
import { MailAccountWireId, MailThreadWireId } from "../mail/wire-ids";
import { ViewerTimeZone } from "../time/time-zone";
import {
  Attendee,
  Availability,
  EventKind,
  EventStatus,
  EventTime,
} from "./calendar";

const MAX_RANGE_MS = 62 * 86_400_000;

export const CalendarId = Schema.String.pipe(Schema.brand("CalendarId"));
export type CalendarId = typeof CalendarId.Type;

export const CalendarEventWireId = Schema.String.pipe(
  Schema.brand("CalendarEventId")
);
export type CalendarEventWireId = typeof CalendarEventWireId.Type;

export const CalendarRange = Schema.Struct({
  from: Schema.Date,
  to: Schema.Date,
  timeZone: Schema.optionalWith(ViewerTimeZone, { default: () => "UTC" }),
}).pipe(
  Schema.filter(
    ({ from, to }) =>
      to > from && to.getTime() - from.getTime() <= MAX_RANGE_MS,
    { message: () => "to must be after from and at most 62 days later" }
  )
);
export type CalendarRange = typeof CalendarRange.Type;

export const CalendarView = Schema.Struct({
  id: CalendarId.annotations({
    description:
      "A calendar. From calendars_list; calendars_select takes these as calendarIds.",
  }),
  accountId: MailAccountWireId.annotations({
    description:
      "The Google account the calendar belongs to, the id from mailboxes_list.",
  }),
  googleId: Schema.String.annotations({
    description:
      "Google Calendar's own id for the calendar, often an email address.",
  }),
  summary: Schema.String,
  color: Schema.NullOr(Schema.String),
  primary: Schema.Boolean,
  selected: Schema.Boolean,
  timeZone: Schema.String,
});
export type CalendarView = typeof CalendarView.Type;

export const CalendarEventView = Schema.Struct({
  id: CalendarEventWireId.annotations({
    description:
      "A calendar event, the id events_get and events_update take. From events_list.",
  }),
  calendarId: CalendarId.annotations({
    description: "A calendar, the id from calendars_list.",
  }),
  title: Schema.String,
  time: EventTime,
  kind: EventKind,
  availability: Availability,
  status: EventStatus,
  meetingLink: Schema.NullOr(Schema.String),
});
export type CalendarEventView = typeof CalendarEventView.Type;

export const EventResponse = Schema.Literal(
  "accepted",
  "declined",
  "tentative"
);
export type EventResponse = typeof EventResponse.Type;

export const EventThread = Schema.Struct({
  id: MailThreadWireId.annotations({
    description:
      "An email thread about the event, the threadId threads_get takes.",
  }),
  subject: Schema.String,
  snippet: Schema.String,
  lastMessageAt: Schema.Date,
});
export type EventThread = typeof EventThread.Type;

export const CalendarEventDetail = Schema.Struct({
  ...CalendarEventView.fields,
  calendar: Schema.Struct({
    summary: Schema.String,
    color: Schema.NullOr(Schema.String),
  }),
  organizer: Schema.NullOr(Schema.String),
  attendees: Schema.Array(Attendee),
  description: Schema.NullOr(Schema.String),
  recurring: Schema.Boolean,
  thread: Schema.NullOr(EventThread),
});
export type CalendarEventDetail = typeof CalendarEventDetail.Type;

export const EventResponseChange = Schema.Struct({ response: EventResponse });
export type EventResponseChange = typeof EventResponseChange.Type;

export const CalendarSelection = Schema.Struct({
  calendarIds: Schema.Array(Schema.String).annotations({
    description: "Ids from calendars_list of every calendar to show.",
  }),
});
export type CalendarSelection = typeof CalendarSelection.Type;
