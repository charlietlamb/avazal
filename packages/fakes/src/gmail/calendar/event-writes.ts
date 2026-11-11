import { Option, Schema } from "effect";
import { optional, readBody } from "../http/json-body";
import { insertEvent, resource, updateEvent } from "./calendar-events";
import {
  type CalendarState,
  calendarError,
  type FakeEvent,
  invalidBody,
} from "./calendar-state";
import { type Occurrence, occurrences } from "./recurrence";

const EventTime = Schema.Union(
  Schema.Struct({
    dateTime: Schema.String,
    timeZone: optional(Schema.String),
  }),
  Schema.Struct({ date: Schema.String })
);

const EventBody = Schema.Struct({
  id: optional(Schema.String),
  attendees: optional(
    Schema.Array(
      Schema.Struct({
        email: Schema.String,
        organizer: optional(Schema.Boolean),
        responseStatus: optional(Schema.String),
        self: optional(Schema.Boolean),
      })
    )
  ),
  conferenceData: optional(
    Schema.Struct({ createRequest: optional(Schema.Unknown) })
  ),
  description: optional(Schema.String),
  end: optional(EventTime),
  eventType: optional(Schema.String),
  extendedProperties: optional(
    Schema.Struct({
      private: optional(
        Schema.Record({ key: Schema.String, value: Schema.String })
      ),
    })
  ),
  hangoutLink: optional(Schema.String),
  location: optional(Schema.String),
  recurrence: optional(Schema.Array(Schema.String)),
  start: optional(EventTime),
  summary: optional(Schema.String),
  transparency: optional(Schema.Literal("opaque", "transparent")),
  visibility: optional(
    Schema.Literal("default", "public", "private", "confidential")
  ),
});

type Incoming = Pick<typeof EventBody.Type, "conferenceData">;

const meetLink = (body: Incoming, id: string) =>
  body.conferenceData?.createRequest === undefined
    ? {}
    : { hangoutLink: `https://meet.google.com/fake-${id}` };

const notify = (state: CalendarState, url: URL, event: FakeEvent) => {
  if (url.searchParams.get("sendUpdates") === "all") {
    state.invites.push({
      eventId: event.id,
      attendees: (event.attendees ?? []).map(({ email }) => email),
    });
  }
};

export const insert = async (
  state: CalendarState,
  calendarId: string,
  request: Request,
  url: URL,
  now: number
) => {
  const decoded = await readBody(EventBody, request);
  if (Option.isNone(decoded)) {
    return invalidBody();
  }
  const { conferenceData, id, ...body } = decoded.value;
  if (body.start === undefined || body.end === undefined) {
    return calendarError(400, "required", "Missing end time.");
  }
  if (id !== undefined && state.events.has(id)) {
    return calendarError(
      409,
      "duplicate",
      "The requested identifier already exists."
    );
  }
  const event = insertEvent(
    state,
    calendarId,
    { ...body, start: body.start, end: body.end },
    now,
    id
  );
  const linked = updateEvent(
    state,
    event.id,
    meetLink({ conferenceData }, event.id),
    now
  );
  notify(state, url, linked ?? event);
  return Response.json(
    resource(state.owner, occurrences(linked ?? event, false)[0] as Occurrence)
  );
};

export const remove = (
  state: CalendarState,
  event: FakeEvent,
  request: Request,
  now: number
) => {
  if (event.status === "cancelled") {
    return calendarError(410, "deleted", "Resource has been deleted");
  }
  const expected = request.headers.get("if-match");
  if (expected !== null && expected !== event.etag) {
    return calendarError(412, "conditionNotMet", "Precondition Failed");
  }
  updateEvent(state, event.id, { status: "cancelled" }, now);
  return new Response(null, { status: 204 });
};

export const patch = async (
  state: CalendarState,
  event: FakeEvent,
  request: Request,
  url: URL,
  now: number
) => {
  const expected = request.headers.get("if-match");
  if (expected !== null && expected !== event.etag) {
    return calendarError(412, "conditionNotMet", "Precondition Failed", {
      locationType: "header",
      location: "If-Match",
    });
  }
  const decoded = await readBody(EventBody, request);
  if (Option.isNone(decoded)) {
    return invalidBody();
  }
  const { conferenceData, ...changes } = decoded.value;
  const updated =
    updateEvent(
      state,
      event.id,
      { ...changes, ...meetLink({ conferenceData }, event.id) },
      now
    ) ?? event;
  notify(state, url, updated);
  return Response.json(
    resource(state.owner, occurrences(updated, false)[0] as Occurrence)
  );
};
