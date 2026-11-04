import { calendarChannelsRelease } from "@avazal/calendar/calendar-channels";
import { CalendarsLive } from "@avazal/calendar/calendars";
import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { MailboxReleases } from "@avazal/mail/disconnect-mailbox";
import { accountHoldsRelease } from "@avazal/scheduling/hold-release";
import { Effect, Layer } from "effect";

export const MailboxReleasesLive = Layer.effect(
  MailboxReleases,
  Effect.all([calendarChannelsRelease, accountHoldsRelease])
).pipe(Layer.provide(Layer.mergeAll(GoogleCalendarLive, CalendarsLive)));
