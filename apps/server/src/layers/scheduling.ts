import { GoogleCalendarLive } from "@avazal/calendar/services/google-calendar";
import { CalendarTimeZoneLive } from "@avazal/scheduling/calendar-time-zone";
import { PreferencesLive } from "@avazal/scheduling/preferences";
import { AvailabilityLive } from "@avazal/scheduling/services/availability";
import { ConfirmMeetingLive } from "@avazal/scheduling/services/confirm-meeting";
import { HoldsLive } from "@avazal/scheduling/services/holds";
import { ProposalsLive } from "@avazal/scheduling/services/proposals";
import { Layer } from "effect";

export const SchedulingLive = ConfirmMeetingLive.pipe(
  Layer.provideMerge(Layer.mergeAll(ProposalsLive, HoldsLive))
).pipe(
  Layer.provideMerge(AvailabilityLive),
  Layer.provideMerge(PreferencesLive.pipe(Layer.provide(CalendarTimeZoneLive))),
  Layer.provide(GoogleCalendarLive)
);
