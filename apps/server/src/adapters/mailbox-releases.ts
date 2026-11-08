import { CalendarsLive } from "@avazal/calendar/repositories/calendars";
import { calendarChannelsRelease } from "@avazal/calendar/services/calendar-channels";
import { GoogleCalendarLive } from "@avazal/calendar/services/google-calendar";
import { MailboxReleases } from "@avazal/mail/services/mailboxes/disconnect-mailbox";
import { accountHoldsRelease } from "@avazal/scheduling/services/hold-release";
import { Effect, Layer } from "effect";

export const MailboxReleasesLive = Layer.effect(
  MailboxReleases,
  Effect.all([calendarChannelsRelease, accountHoldsRelease])
).pipe(Layer.provide(Layer.mergeAll(GoogleCalendarLive, CalendarsLive)));
