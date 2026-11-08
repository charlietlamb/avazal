import {
  CalendarEventDetail,
  CalendarEventView,
  CalendarView,
  type EventResponse,
} from "@avazal/schema/calendar/api";
import { Schema } from "effect";
import type { CalendarWindow } from "@/calendar/layout/calendar-layout";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const Calendars = Schema.Array(CalendarView);
const eventPath = (eventId: string) =>
  `/v1/calendar/events/${encodeURIComponent(eventId)}`;

export const fetchCalendarEvents = (
  { from, to, timeZone }: CalendarWindow,
  signal?: AbortSignal
) => {
  const query = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
    timeZone,
  });
  return requestJson(
    Schema.Array(CalendarEventView),
    `/v1/calendar/events?${query}`,
    { signal }
  );
};

export const fetchCalendars = (signal?: AbortSignal) =>
  requestJson(Calendars, "/v1/calendar/calendars", { signal });

export const selectCalendars = (calendarIds: readonly string[]) =>
  requestJson(
    Calendars,
    "/v1/calendar/calendars/selection",
    jsonBody("PUT", { calendarIds })
  );

export const fetchEventDetail = (eventId: string, signal?: AbortSignal) =>
  requestJson(CalendarEventDetail, eventPath(eventId), { signal });

export const respondToEvent = async (
  eventId: string,
  response: EventResponse
) => {
  await request(
    `${eventPath(eventId)}/response`,
    jsonBody("PUT", { response })
  );
};
