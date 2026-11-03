import type {
  Attendee,
  Availability,
  EventKind,
  EventStatus,
  EventTime,
} from "@avazal/schema/calendar";
import { Schema } from "effect";
import { eventTimeOf, GoogleEventTime } from "./event-time";

export const GoogleEvent = Schema.Struct({
  id: Schema.String,
  status: Schema.optional(Schema.String),
  etag: Schema.optional(Schema.String),
  summary: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  updated: Schema.optional(Schema.String),
  start: Schema.optional(GoogleEventTime),
  end: Schema.optional(GoogleEventTime),
  transparency: Schema.optional(Schema.String),
  visibility: Schema.optional(Schema.String),
  eventType: Schema.optional(Schema.String),
  recurringEventId: Schema.optional(Schema.String),
  hangoutLink: Schema.optional(Schema.String),
  organizer: Schema.optional(
    Schema.Struct({ email: Schema.optional(Schema.String) })
  ),
  attendees: Schema.optional(
    Schema.Array(
      Schema.Struct({
        email: Schema.optional(Schema.String),
        displayName: Schema.optional(Schema.String),
        responseStatus: Schema.optional(Schema.String),
        self: Schema.optional(Schema.Boolean),
        organizer: Schema.optional(Schema.Boolean),
      })
    )
  ),
  conferenceData: Schema.optional(
    Schema.Struct({
      entryPoints: Schema.optional(
        Schema.Array(
          Schema.Struct({
            entryPointType: Schema.optional(Schema.String),
            uri: Schema.optional(Schema.String),
          })
        )
      ),
    })
  ),
  extendedProperties: Schema.optional(
    Schema.Struct({
      private: Schema.optional(
        Schema.Record({ key: Schema.String, value: Schema.String })
      ),
    })
  ),
});
export type GoogleEvent = typeof GoogleEvent.Type;

export const decodeGoogleEvent = Schema.decodeUnknownSync(GoogleEvent);

export interface CalendarEvent {
  readonly attendees: readonly Attendee[];
  readonly availability: Availability;
  readonly description: string | null;
  readonly etag: string | null;
  readonly googleId: string;
  readonly holdId: string | null;
  readonly kind: EventKind;
  readonly meetingLink: string | null;
  readonly organizer: string | null;
  readonly private: boolean;
  readonly recurringEventId: string | null;
  readonly remoteUpdatedAt: Date | null;
  readonly status: EventStatus;
  readonly time: EventTime;
  readonly title: string;
}

export type CalendarEventChange =
  | { readonly _tag: "Upsert"; readonly event: CalendarEvent }
  | { readonly _tag: "Removed"; readonly googleId: string };

const GOOGLE_KINDS: ReadonlySet<string> = new Set([
  "focusTime",
  "outOfOffice",
  "workingLocation",
]);
const RESPONSES: ReadonlySet<string> = new Set([
  "declined",
  "tentative",
  "accepted",
]);

const PRIVATE: ReadonlySet<string> = new Set(["private", "confidential"]);

const kindOf = (event: GoogleEvent, holdId: string | null): EventKind => {
  if (holdId !== null) {
    return "avazalHold";
  }
  return event.eventType !== undefined && GOOGLE_KINDS.has(event.eventType)
    ? (event.eventType as EventKind)
    : "default";
};

const attendeesOf = (event: GoogleEvent): Attendee[] =>
  (event.attendees ?? []).flatMap((attendee) =>
    attendee.email === undefined
      ? []
      : [
          {
            email: attendee.email,
            name: attendee.displayName ?? null,
            responseStatus:
              attendee.responseStatus !== undefined &&
              RESPONSES.has(attendee.responseStatus)
                ? (attendee.responseStatus as Attendee["responseStatus"])
                : "needsAction",
            self: attendee.self ?? false,
            organizer: attendee.organizer ?? false,
          },
        ]
  );

const meetingLinkOf = (event: GoogleEvent) =>
  event.hangoutLink ??
  event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === "video"
  )?.uri ??
  null;

export const changeOf = (
  event: GoogleEvent,
  calendarTimeZone: string
): CalendarEventChange => {
  const removed = { _tag: "Removed", googleId: event.id } as const;
  if (event.status === "cancelled") {
    return removed;
  }
  const time = eventTimeOf(
    event.start ?? {},
    event.end ?? {},
    calendarTimeZone
  );
  if (time === undefined) {
    return removed;
  }
  const holdId = event.extendedProperties?.private?.avazalHoldId ?? null;
  return {
    _tag: "Upsert",
    event: {
      googleId: event.id,
      etag: event.etag ?? null,
      status: event.status === "tentative" ? "tentative" : "confirmed",
      title: event.summary ?? "",
      description: event.description?.trim() || null,
      time,
      kind: kindOf(event, holdId),
      availability: event.transparency === "transparent" ? "free" : "busy",
      holdId,
      organizer: event.organizer?.email ?? null,
      private: PRIVATE.has(event.visibility ?? ""),
      recurringEventId: event.recurringEventId ?? null,
      meetingLink: meetingLinkOf(event),
      remoteUpdatedAt:
        event.updated === undefined ? null : new Date(event.updated),
      attendees: attendeesOf(event),
    },
  };
};
