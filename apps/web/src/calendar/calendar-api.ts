import {
  CalendarEventDetail,
  CalendarEventView,
  CalendarView,
  type EventResponse,
} from "@avazal/schema/calendar-api";
import { Schema } from "effect";
import type { CalendarWindow } from "@/calendar/calendar-layout";
import { jsonBody, request } from "@/mail/mail-api";

const decodeEvents = Schema.decodeUnknownSync(Schema.Array(CalendarEventView));
const decodeCalendars = Schema.decodeUnknownSync(Schema.Array(CalendarView));
const decodeDetail = Schema.decodeUnknownSync(CalendarEventDetail);

export const fetchCalendarEvents = async (
  { from, to, timeZone }: CalendarWindow,
  signal?: AbortSignal
) => {
  const query = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
    timeZone,
  });
  const response = await request(`/v1/calendar/events?${query}`, { signal });
  return decodeEvents(await response.json());
};

export const fetchCalendars = async (signal?: AbortSignal) => {
  const response = await request("/v1/calendar/calendars", { signal });
  return decodeCalendars(await response.json());
};

export const selectCalendars = async (calendarIds: readonly string[]) => {
  const response = await request(
    "/v1/calendar/calendars/selection",
    jsonBody("PUT", { calendarIds })
  );
  return decodeCalendars(await response.json());
};

export const fetchEventDetail = async (
  eventId: string,
  signal?: AbortSignal
) => {
  const response = await request(
    `/v1/calendar/events/${encodeURIComponent(eventId)}`,
    { signal }
  );
  return decodeDetail(await response.json());
};

export const respondToEvent = async (
  eventId: string,
  response: EventResponse
) => {
  await request(
    `/v1/calendar/events/${encodeURIComponent(eventId)}/response`,
    jsonBody("PUT", { response })
  );
};
