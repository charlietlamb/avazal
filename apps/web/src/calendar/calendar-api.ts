import { CalendarEventView, CalendarView } from "@avazal/schema/calendar-api";
import { Schema } from "effect";
import type { CalendarWindow } from "@/calendar/calendar-layout";
import { jsonBody, request } from "@/mail/mail-api";

const decodeEvents = Schema.decodeUnknownSync(Schema.Array(CalendarEventView));
const decodeCalendars = Schema.decodeUnknownSync(Schema.Array(CalendarView));

export const fetchCalendarEvents = async ({
  from,
  to,
  timeZone,
}: CalendarWindow) => {
  const query = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
    timeZone,
  });
  const response = await request(`/v1/calendar/events?${query}`);
  return decodeEvents(await response.json());
};

export const fetchCalendars = async () =>
  decodeCalendars(await (await request("/v1/calendar/calendars")).json());

export const selectCalendars = async (calendarIds: readonly string[]) =>
  decodeCalendars(
    await (
      await request(
        "/v1/calendar/calendars/selection",
        jsonBody("PUT", { calendarIds })
      )
    ).json()
  );
