import { stop, watch } from "./calendar-channels";
import { resource } from "./calendar-events";
import {
  CALENDAR_PREFIX,
  type CalendarState,
  notFound,
} from "./calendar-state";
import { listEvents } from "./event-listing";
import { insert, patch, remove } from "./event-writes";
import { freeBusy } from "./free-busy";
import { type Occurrence, occurrences } from "./recurrence";

const calendarList = (state: CalendarState) =>
  Response.json({
    kind: "calendar#calendarList",
    items: [...state.calendars.values()].map((calendar) => ({
      kind: "calendar#calendarListEntry",
      id: calendar.id,
      summary: calendar.summary,
      timeZone: calendar.timeZone ?? "UTC",
      accessRole: "owner",
      ...(calendar.primary ? { primary: true } : {}),
      selected: true,
    })),
  });

const EVENTS = /^\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/;

export const isCalendarPath = (path: string) =>
  path.startsWith(CALENDAR_PREFIX);

export const handleCalendar = (
  state: CalendarState,
  request: Request,
  url: URL,
  now: number
): Response | Promise<Response> => {
  const path = url.pathname.slice(CALENDAR_PREFIX.length);
  const { method } = request;
  if (method === "GET" && path === "/users/me/calendarList") {
    return calendarList(state);
  }
  if (method === "POST" && path === "/freeBusy") {
    return freeBusy(state, request);
  }
  if (method === "POST" && path === "/channels/stop") {
    return stop(state, request);
  }
  const match = path.match(EVENTS);
  const calendarId = decodeURIComponent(match?.[1] ?? "");
  if (!(match && state.calendars.has(calendarId))) {
    return notFound();
  }
  const eventId = match[2];
  if (eventId === undefined) {
    if (method === "GET") {
      return listEvents(state, calendarId, url);
    }
    return method === "POST"
      ? insert(state, calendarId, request, url, now)
      : notFound();
  }
  if (eventId === "watch" && method === "POST") {
    return watch(state, calendarId, request, now);
  }
  const event = state.events.get(eventId);
  if (event?.calendarId !== calendarId) {
    return notFound();
  }
  if (method === "GET") {
    return Response.json(
      resource(state.owner, occurrences(event, false)[0] as Occurrence)
    );
  }
  if (method === "PATCH") {
    return patch(state, event, request, url, now);
  }
  if (method === "DELETE") {
    return remove(state, event, request, now);
  }
  return notFound();
};
