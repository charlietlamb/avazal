import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { AvailabilityLive } from "@avazal/scheduling/availability";
import { CalendarTimeZoneLive } from "@avazal/scheduling/calendar-time-zone";
import { PreferencesLive } from "@avazal/scheduling/preferences";
import { ProposalsLive } from "@avazal/scheduling/proposals";
import { Layer } from "effect";

export const SchedulingLive = ProposalsLive.pipe(
  Layer.provideMerge(
    AvailabilityLive.pipe(
      Layer.provideMerge(
        PreferencesLive.pipe(Layer.provide(CalendarTimeZoneLive))
      ),
      Layer.provide(GoogleCalendarLive)
    )
  )
);
