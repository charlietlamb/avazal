import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { AvailabilityLive } from "@avazal/scheduling/availability";
import { CalendarTimeZoneLive } from "@avazal/scheduling/calendar-time-zone";
import { ConfirmMeetingLive } from "@avazal/scheduling/confirm-meeting";
import { HoldsLive } from "@avazal/scheduling/holds";
import { PreferencesLive } from "@avazal/scheduling/preferences";
import { ProposalsLive } from "@avazal/scheduling/proposals";
import { Layer } from "effect";

export const SchedulingLive = ConfirmMeetingLive.pipe(
  Layer.provideMerge(Layer.mergeAll(ProposalsLive, HoldsLive))
).pipe(
  Layer.provideMerge(AvailabilityLive),
  Layer.provideMerge(PreferencesLive.pipe(Layer.provide(CalendarTimeZoneLive))),
  Layer.provide(GoogleCalendarLive)
);
