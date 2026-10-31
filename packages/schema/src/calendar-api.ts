import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  Attendee,
  Availability,
  EventKind,
  EventStatus,
  EventTime,
} from "./calendar";
import { ServerUnreachable } from "./errors";
import { Authentication } from "./principal";

const MAX_RANGE_MS = 62 * 86_400_000;

const isTimeZone = (zone: string) => {
  try {
    return (
      new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions()
        .timeZone !== ""
    );
  } catch {
    return false;
  }
};

export const ViewerTimeZone = Schema.String.pipe(
  Schema.filter(isTimeZone, { message: () => "unknown time zone" })
);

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
  id: Schema.String,
  accountId: Schema.String,
  googleId: Schema.String,
  summary: Schema.String,
  color: Schema.NullOr(Schema.String),
  primary: Schema.Boolean,
  selected: Schema.Boolean,
  timeZone: Schema.String,
});
export type CalendarView = typeof CalendarView.Type;

export const CalendarEventView = Schema.Struct({
  id: Schema.String,
  calendarId: Schema.String,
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
  id: Schema.String,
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

const EventPath = Schema.Struct({ eventId: Schema.String });

export const EventResponseChange = Schema.Struct({ response: EventResponse });
export type EventResponseChange = typeof EventResponseChange.Type;

export const CalendarSelection = Schema.Struct({
  calendarIds: Schema.Array(Schema.String),
});
export type CalendarSelection = typeof CalendarSelection.Type;

export class CalendarApi extends HttpApiGroup.make("calendar")
  .add(
    HttpApiEndpoint.get("listEvents", "/v1/calendar/events")
      .setUrlParams(CalendarRange)
      .addSuccess(Schema.Array(CalendarEventView))
  )
  .add(
    HttpApiEndpoint.get("eventDetail", "/v1/calendar/events/:eventId")
      .setPath(EventPath)
      .addSuccess(CalendarEventDetail)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put(
      "respondToEvent",
      "/v1/calendar/events/:eventId/response"
    )
      .setPath(EventPath)
      .setPayload(EventResponseChange)
      .addSuccess(Schema.Void)
      .addError(HttpApiError.NotFound)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.get("listCalendars", "/v1/calendar/calendars").addSuccess(
      Schema.Array(CalendarView)
    )
  )
  .add(
    HttpApiEndpoint.put("selectCalendars", "/v1/calendar/calendars/selection")
      .setPayload(CalendarSelection)
      .addSuccess(Schema.Array(CalendarView))
      .addError(ServerUnreachable)
  )
  .middleware(Authentication) {}
