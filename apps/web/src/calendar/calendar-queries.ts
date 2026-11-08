import type {
  CalendarEventDetail,
  CalendarEventView,
} from "@avazal/schema/calendar/api";
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import { Schema } from "effect";
import {
  fetchCalendarEvents,
  fetchCalendars,
  fetchEventDetail,
} from "@/calendar/calendar-api";
import {
  type CalendarPlace,
  daysWindow,
  rangeDays,
  stepDate,
} from "@/calendar/calendar-range";
import type { CalendarWindow } from "@/calendar/layout/calendar-layout";
import { STREAMED } from "@/data/policy";

const CALENDAR_KEY = ["calendar"] as const;
export const EVENTS_KEY = [...CALENDAR_KEY, "events"] as const;

const isEventsSpan = Schema.is(
  Schema.Struct({
    from: Schema.String,
    to: Schema.String,
    timeZone: Schema.String,
  })
);

export const calendarEventsQuery = (window: CalendarWindow) =>
  queryOptions({
    queryKey: [
      ...EVENTS_KEY,
      {
        from: window.from.toISOString(),
        to: window.to.toISOString(),
        timeZone: window.timeZone,
      },
    ],
    queryFn: ({ signal }) => fetchCalendarEvents(window, signal),
    ...STREAMED,
    placeholderData: keepPreviousData,
  });

type Events = readonly CalendarEventView[];

export const coveringEvents = (
  queryClient: QueryClient,
  window: CalendarWindow
): Events | undefined => {
  const from = window.from.toISOString();
  const to = window.to.toISOString();
  return queryClient
    .getQueriesData<Events>({ queryKey: EVENTS_KEY })
    .find(([key, events]) => {
      const span = key[EVENTS_KEY.length];
      return (
        events !== undefined &&
        isEventsSpan(span) &&
        span.timeZone === window.timeZone &&
        span.from <= from &&
        span.to >= to
      );
    })?.[1];
};

export const eventDetailQuery = (eventId: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, "event", eventId],
    queryFn: ({ signal }) => fetchEventDetail(eventId, signal),
    ...STREAMED,
  });

export const listedEventDetail = (
  queryClient: QueryClient,
  eventId: string
): CalendarEventDetail | undefined => {
  const event = queryClient
    .getQueriesData<Events>({ queryKey: EVENTS_KEY })
    .flatMap(([, events]) => events ?? [])
    .find(({ id }) => id === eventId);
  if (event === undefined) {
    return;
  }
  const calendar = queryClient
    .getQueryData(calendarsQuery().queryKey)
    ?.find(({ id }) => id === event.calendarId);
  return {
    ...event,
    calendar: {
      summary: calendar?.summary ?? "",
      color: calendar?.color ?? null,
    },
    organizer: null,
    attendees: [],
    description: null,
    recurring: false,
    thread: null,
  };
};

export const calendarsQuery = () =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, "calendars"],
    queryFn: ({ signal }) => fetchCalendars(signal),
    ...STREAMED,
  });

export const refreshCalendar = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });

export const refreshCalendarEvents = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: EVENTS_KEY });

const placeWindow = ({ date, view }: CalendarPlace, timeZone: string) =>
  daysWindow(rangeDays(view, date), timeZone);

export const prefetchAroundPlace = async (
  queryClient: QueryClient,
  place: CalendarPlace,
  timeZone: string
) => {
  await queryClient.prefetchQuery(
    calendarEventsQuery(placeWindow(place, timeZone))
  );
  await Promise.all(
    ([-1, 1] as const).map((direction) =>
      queryClient.prefetchQuery(
        calendarEventsQuery(
          placeWindow(
            {
              view: place.view,
              date: stepDate(place.view, place.date, direction),
            },
            timeZone
          )
        )
      )
    )
  );
};
