import { notifyCalendar } from "./calendar-channels";
import type {
  CalendarState,
  FakeEvent,
  FakeEventInput,
} from "./calendar-state";
import type { Occurrence } from "./recurrence";

export const resource = (owner: string, occurrence: Occurrence) => {
  const { event } = occurrence;
  if (event.status === "cancelled") {
    return { id: occurrence.id, status: event.status };
  }
  return {
    kind: "calendar#event",
    id: occurrence.id,
    etag: event.etag,
    status: event.status,
    summary: event.summary,
    description: event.description,
    location: event.location,
    start: occurrence.start,
    end: occurrence.end,
    transparency: event.transparency,
    visibility: event.visibility,
    eventType: event.eventType ?? "default",
    attendees: event.attendees,
    organizer: { email: owner, self: true },
    hangoutLink: event.hangoutLink,
    extendedProperties: event.extendedProperties,
    ...(occurrence.recurring
      ? { recurringEventId: event.id, originalStartTime: occurrence.start }
      : { recurrence: event.recurrence }),
    iCalUID: `${event.id}@google.com`,
    updated: event.updated,
  };
};

const store = (
  state: CalendarState,
  previous: Omit<FakeEvent, "etag" | "updated" | "version">,
  now: number
) => {
  state.version += 1;
  const event: FakeEvent = {
    ...previous,
    etag: `"${state.version}"`,
    updated: new Date(now).toISOString(),
    version: state.version,
  };
  state.events.set(event.id, event);
  notifyCalendar(state, event.calendarId, now);
  return event;
};

export const insertEvent = (
  state: CalendarState,
  calendarId: string,
  input: FakeEventInput,
  now: number,
  id?: string
) => {
  state.nextId += 1;
  return store(
    state,
    {
      ...input,
      calendarId,
      id: id ?? `evt${String(state.nextId).padStart(4, "0")}`,
      status: "confirmed",
    },
    now
  );
};

export const updateEvent = (
  state: CalendarState,
  eventId: string,
  changes: Partial<FakeEventInput> & { readonly status?: FakeEvent["status"] },
  now: number
) => {
  const event = state.events.get(eventId);
  return event === undefined
    ? undefined
    : store(state, { ...event, ...changes }, now);
};
