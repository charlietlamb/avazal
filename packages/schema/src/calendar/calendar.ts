import { Schema } from "effect";

export const CalendarDate = Schema.String.pipe(
  Schema.pattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.brand("CalendarDate")
);
export type CalendarDate = typeof CalendarDate.Type;

export const EventTime = Schema.Union(
  Schema.TaggedStruct("Timed", {
    start: Schema.Date,
    end: Schema.Date,
    timeZone: Schema.String,
  }),
  Schema.TaggedStruct("AllDay", {
    startDate: CalendarDate,
    endDate: CalendarDate,
  })
);
export type EventTime = typeof EventTime.Type;

export const Availability = Schema.Literal("busy", "free");
export type Availability = typeof Availability.Type;

export const EventKind = Schema.Literal(
  "default",
  "focusTime",
  "outOfOffice",
  "workingLocation",
  "avazalHold"
);
export type EventKind = typeof EventKind.Type;

export const EventStatus = Schema.Literal("confirmed", "tentative");
export type EventStatus = typeof EventStatus.Type;

export const ResponseStatus = Schema.Literal(
  "needsAction",
  "declined",
  "tentative",
  "accepted"
);

export const Attendee = Schema.Struct({
  email: Schema.String,
  name: Schema.NullOr(Schema.String),
  responseStatus: ResponseStatus,
  self: Schema.Boolean,
  organizer: Schema.Boolean,
});
export type Attendee = typeof Attendee.Type;

export const CalendarPushHeaders = Schema.Struct({
  "x-goog-channel-id": Schema.String,
  "x-goog-channel-token": Schema.optional(Schema.String),
  "x-goog-resource-id": Schema.String,
  "x-goog-resource-state": Schema.String,
});
export type CalendarPushHeaders = typeof CalendarPushHeaders.Type;
