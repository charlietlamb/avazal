import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { AvailabilityLive } from "@avazal/scheduling/availability";
import {
  NoCalendarTimeZone,
  PreferencesLive,
} from "@avazal/scheduling/preferences";
import { Layer } from "effect";

export const SchedulingLive = AvailabilityLive.pipe(
  Layer.provideMerge(PreferencesLive.pipe(Layer.provide(NoCalendarTimeZone))),
  Layer.provide(GoogleCalendarLive)
);
