import { randomBytes, randomUUID } from "node:crypto";
import { DateTime, Effect, Option } from "effect";
import { CalendarProvider } from "../ports/calendar-provider";
import { Calendars, type StoredCalendar } from "../repositories/calendars";
import { hashChannelToken, makeCalendarChannels } from "./calendar-channels";
import { CalendarConfig } from "./calendar-config";
import { CalendarJobs } from "./calendar-jobs";

export const makeCalendarHandover = Effect.gen(function* () {
  const provider = yield* CalendarProvider;
  const calendars = yield* Calendars;
  const config = yield* CalendarConfig;
  const jobs = yield* CalendarJobs;
  const { stopChannel } = yield* makeCalendarChannels;

  const requestCatchUp = (calendar: StoredCalendar) =>
    jobs
      .enqueue({
        _tag: "CalendarSync",
        accountId: calendar.accountId,
        calendarId: calendar.googleId,
      })
      .pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("calendar catch-up sync not queued").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        )
      );

  return (calendar: StoredCalendar) =>
    Option.match(config.webhookUrl, {
      onNone: () => Effect.void,
      onSome: (address) =>
        Effect.gen(function* () {
          const request = yield* Effect.sync(() => ({
            address,
            id: `${calendar.accountId}-${randomUUID().replaceAll("-", "")}`,
            token: randomBytes(32).toString("hex"),
          }));
          const channel = yield* provider.watch(
            calendar.accountId,
            calendar.googleId,
            request
          );
          yield* calendars.setChannel(
            calendar,
            {
              id: channel.id,
              resourceId: channel.resourceId,
              tokenHash: hashChannelToken(request.token),
              expiresAt: channel.expiresAt,
            },
            yield* DateTime.nowAsDate
          );
          yield* stopChannel(calendar);
          if (calendar.channelId !== null) {
            yield* requestCatchUp(calendar);
          }
        }).pipe(
          Effect.withSpan("CalendarHandover.watch"),
          Effect.annotateLogs({
            accountId: calendar.accountId,
            calendarId: calendar.googleId,
          })
        ),
    });
});
