import { Schema } from "effect";
import { GoogleEvent } from "./calendar-event";

export const CalendarList = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      summary: Schema.optional(Schema.String),
      summaryOverride: Schema.optional(Schema.String),
      timeZone: Schema.optional(Schema.String),
      primary: Schema.optional(Schema.Boolean),
      selected: Schema.optional(Schema.Boolean),
      backgroundColor: Schema.optional(Schema.String),
    })
  ),
  nextPageToken: Schema.optional(Schema.String),
});

export const EventsList = Schema.Struct({
  items: Schema.Array(GoogleEvent),
  nextPageToken: Schema.optional(Schema.String),
  nextSyncToken: Schema.optional(Schema.String),
});

export const FreeBusy = Schema.Struct({
  calendars: Schema.Record({
    key: Schema.String,
    value: Schema.Struct({
      busy: Schema.optionalWith(
        Schema.Array(Schema.Struct({ start: Schema.Date, end: Schema.Date })),
        { default: () => [] }
      ),
      errors: Schema.optionalWith(Schema.Array(Schema.Unknown), {
        default: () => [],
      }),
    }),
  }),
});

export const Channel = Schema.Struct({
  id: Schema.String,
  resourceId: Schema.String,
  expiration: Schema.NumberFromString,
});

export const Written = Schema.Struct({
  id: Schema.String,
  etag: Schema.String,
});
