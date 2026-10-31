import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import {
  fetchCalendarEvents,
  fetchCalendars,
  fetchEventDetail,
} from "@/calendar/calendar-api";
import type { CalendarWindow } from "@/calendar/calendar-layout";

const CALENDAR_KEY = ["calendar"] as const;
const EVENTS_KEY = [...CALENDAR_KEY, "events"] as const;

export const calendarEventsQuery = (window: CalendarWindow) =>
  queryOptions({
    queryKey: [
      ...EVENTS_KEY,
      window.from.toISOString(),
      window.to.toISOString(),
      window.timeZone,
    ],
    queryFn: ({ signal }) => fetchCalendarEvents(window, signal),
    placeholderData: keepPreviousData,
  });

export const eventDetailQuery = (eventId: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, "event", eventId],
    queryFn: ({ signal }) => fetchEventDetail(eventId, signal),
  });

export const calendarsQuery = () =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, "calendars"],
    queryFn: ({ signal }) => fetchCalendars(signal),
  });

export const refreshCalendar = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });

export const refreshCalendarEvents = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: EVENTS_KEY });
