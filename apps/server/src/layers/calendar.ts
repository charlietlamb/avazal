import { CalendarsLive } from "@avazal/calendar/repositories/calendars";
import { CalendarEventsLive } from "@avazal/calendar/repositories/events";
import { CalendarJobsLive } from "@avazal/calendar/services/calendar-jobs";
import { CalendarReadsLive } from "@avazal/calendar/services/calendar-reads";
import { CalendarSyncLive } from "@avazal/calendar/services/calendar-sync";
import { EventDetailsLive } from "@avazal/calendar/services/event-details";
import { GoogleCalendarLive } from "@avazal/calendar/services/google-calendar";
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
