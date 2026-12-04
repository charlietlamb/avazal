import { createHash } from "node:crypto";
import type { MailboxRelease } from "@avazal/mail/services/mailboxes/disconnect-mailbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { DateTime, Effect } from "effect";
import { CalendarProvider } from "../ports/calendar-provider";
import { Calendars, type StoredCalendar } from "../repositories/calendars";

export const hashChannelToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const makeCalendarChannels = Effect.gen(function* () {
  const provider = yield* CalendarProvider;
  const calendars = yield* Calendars;

  const stopChannel = (calendar: StoredCalendar) =>
    calendar.channelId === null || calendar.channelResourceId === null
      ? Effect.void
      : provider
          .stop(calendar.accountId, {
            id: calendar.channelId,
            resourceId: calendar.channelResourceId,
          })
          .pipe(
            Effect.catchAll((error) =>
              Effect.logWarning("calendar channel stop failed").pipe(
                Effect.annotateLogs({ error: error._tag })
              )
            )
          );

  const releaseChannel = (calendar: StoredCalendar) =>
    Effect.zipRight(
      stopChannel(calendar),
      Effect.flatMap(DateTime.nowAsDate, (at) =>
        calendars.setChannel(calendar, null, at)
      )
    );

  return { stopChannel, releaseChannel };
});

export const calendarChannelsRelease = Effect.gen(function* () {
  const calendars = yield* Calendars;
  const { releaseChannel } = yield* makeCalendarChannels;
  const release: MailboxRelease = {
    name: "calendar-channels",
    release: (accountId: MailAccountId) =>
      calendars.list(accountId).pipe(
        Effect.flatMap((listed) =>
          Effect.forEach(listed, releaseChannel, { discard: true })
        ),
        Effect.withSpan("CalendarChannels.release"),
        Effect.annotateLogs({ accountId })
      ),
  };
  return release;
});
