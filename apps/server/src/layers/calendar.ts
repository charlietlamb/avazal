import { CalendarEventsLive } from "@avazal/calendar/calendar-events";
import { CalendarJobsLive } from "@avazal/calendar/calendar-jobs";
import { CalendarReadsLive } from "@avazal/calendar/calendar-reads";
import { CalendarSyncLive } from "@avazal/calendar/calendar-sync";
import { CalendarsLive } from "@avazal/calendar/calendars";
import { EventDetailsLive } from "@avazal/calendar/event-details";
import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { Layer } from "effect";
import { CalendarContactsLive } from "../adapters/calendar-contacts";

export const CalendarLive = Layer.mergeAll(
  CalendarSyncLive,
  EventDetailsLive.pipe(Layer.provideMerge(CalendarReadsLive))
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      GoogleCalendarLive,
      CalendarsLive,
      CalendarEventsLive,
      CalendarJobsLive,
      CalendarContactsLive
    )
  )
);
