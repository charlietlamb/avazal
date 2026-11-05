import { insertEvent, resource, updateEvent } from "./calendar-events";
import {
  type CalendarState,
  calendarError,
  type FakeEvent,
  type FakeEventInput,
} from "./calendar-state";
import { type Occurrence, occurrences } from "./recurrence";

interface Incoming extends Partial<FakeEventInput> {
  readonly conferenceData?: { readonly createRequest?: unknown };
}

const meetLink = (body: Incoming, id: string) =>
  body.conferenceData?.createRequest === undefined
    ? {}
    : { hangoutLink: `https://meet.google.com/fake-${id}` };

export const insert = async (
  state: CalendarState,
  calendarId: string,
  request: Request,
  now: number
) => {
  const {
    conferenceData: _,
    id,
    ...body
  } = (await request.json()) as Incoming & { readonly id?: string };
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
    meetLink(body as Incoming, event.id),
    now
  );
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
  const { conferenceData, ...changes } = (await request.json()) as Incoming;
  const updated =
    updateEvent(
      state,
      event.id,
      { ...changes, ...meetLink({ conferenceData }, event.id) },
      now
    ) ?? event;
  if (url.searchParams.get("sendUpdates") === "all") {
    state.invites.push({
      eventId: event.id,
      attendees: (updated.attendees ?? []).map(({ email }) => email),
    });
  }
  return Response.json(
    resource(state.owner, occurrences(updated, false)[0] as Occurrence)
  );
};
