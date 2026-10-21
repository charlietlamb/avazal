import { timingSafeEqual } from "node:crypto";
import type { RateLimited, Transient } from "@avazal/google-sync/errors";
import type { SyncFleet, SyncTrigger } from "@avazal/google-sync/sync-resource";
import {
  SyncRunner,
  SyncRunnerLive,
  withSyncSignals,
} from "@avazal/google-sync/sync-runner";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import {
  type CalendarError,
  CalendarProvider,
} from "../ports/calendar-provider";
import {
  type CalendarAccount,
  Calendars,
  type StoredCalendar,
} from "../repositories/calendars";
import { CalendarJobs } from "./calendar-jobs";
import { hashChannelToken, makeCalendarResources } from "./calendar-resource";

export interface CalendarPush {
  readonly channelId: string;
  readonly resourceId: string;
  readonly state: string;
  readonly token: string | undefined;
}

export type CalendarPushOutcome =
  | "enqueued"
  | "handshake"
  | "rejected"
  | "stopped";

const sameHash = (token: string | undefined, hash: string | null) =>
  token !== undefined &&
  hash !== null &&
  timingSafeEqual(Buffer.from(hashChannelToken(token)), Buffer.from(hash));

const accountOfChannel = (channelId: string) =>
  channelId.slice(0, Math.max(0, channelId.lastIndexOf("-")));

type JobResult = Effect.Effect<void, RateLimited | Transient>;

// One day after a window listing, its far edge is a day short of 180 days.
const EXTEND_BEFORE = Duration.days(179);

export interface CalendarSyncShape {
  readonly backfill: (accountId: string) => JobResult;
  readonly extendWindows: () => Effect.Effect<number, Transient>;
  readonly notify: (
    push: CalendarPush
  ) => Effect.Effect<CalendarPushOutcome, Transient>;
  readonly renewWatch: (accountId: string, calendarId: string) => JobResult;
  readonly renewWatches: () => Effect.Effect<number, Transient>;
  readonly sweepStale: () => Effect.Effect<number, Transient>;
  readonly sync: (
    accountId: string,
    calendarId: string,
    trigger: SyncTrigger
  ) => JobResult;
}

export class CalendarSync extends Context.Tag("@avazal/calendar/CalendarSync")<
  CalendarSync,
  CalendarSyncShape
>() {}

const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

export const CalendarSyncLive = Layer.effect(
  CalendarSync,
  Effect.gen(function* () {
    const runner = yield* SyncRunner;
    const calendars = yield* Calendars;
    const provider = yield* CalendarProvider;
    const resources = yield* makeCalendarResources;
    const jobs = yield* CalendarJobs;

    const fleet: SyncFleet<StoredCalendar, Transient> = {
      resource: "calendar",
      watchesDueBefore: calendars.watchesDueBefore,
      renew: ({ accountId, googleId }) =>
        jobs.enqueue({
          _tag: "RenewCalendarWatch",
          accountId,
          calendarId: googleId,
        }),
      syncable: calendars.syncable,
      stalledBackfills: calendars.stalledBackfills,
      sync: ({ accountId, googleId }) =>
        jobs.enqueue({ _tag: "CalendarSync", accountId, calendarId: googleId }),
      backfill: ({ accountId }) =>
        jobs.enqueue({ _tag: "CalendarBackfill", accountId }),
    };

    const job = (
      accountId: string,
      name: string,
      body: (account: CalendarAccount) => Effect.Effect<void, CalendarError>
    ): JobResult =>
      Effect.gen(function* () {
        const account = yield* calendars.account(accountId);
        if (account?.active) {
          yield* body(account).pipe(
            withSyncSignals(resources.signals(account))
          );
        }
      }).pipe(
        Effect.withSpan(`CalendarSync.${name}`),
        Effect.annotateLogs({ accountId })
      );

    const withCalendar = (
      account: CalendarAccount,
      calendarId: string,
      body: (calendar: StoredCalendar) => Effect.Effect<void, CalendarError>
    ) =>
      Effect.flatMap(
        calendars.find(account.accountId, calendarId),
        (calendar) => (calendar?.selected ? body(calendar) : Effect.void)
      );

    return CalendarSync.of({
      backfill: (accountId) =>
        job(accountId, "backfill", (account) =>
          Effect.gen(function* () {
            const entries = yield* provider.calendars(accountId);
            const stored = yield* calendars.replaceList(
              account,
              entries,
              yield* now
            );
            yield* Effect.forEach(
              stored.filter((calendar) => calendar.selected),
              (calendar) => {
                const resource = resources.forCalendar(account, calendar);
                return runner
                  .syncNow(resource, "push")
                  .pipe(
                    Effect.zipRight(
                      calendar.watchExpiresAt === null
                        ? resource.watch
                        : Effect.void
                    )
                  );
              },
              { discard: true }
            );
          })
        ),
      sync: (accountId, calendarId, trigger) =>
        job(accountId, "sync", (account) =>
          withCalendar(account, calendarId, (calendar) =>
            runner.syncNow(resources.forCalendar(account, calendar), trigger)
          )
        ),
      renewWatch: (accountId, calendarId) =>
        job(accountId, "renewWatch", (account) =>
          withCalendar(
            account,
            calendarId,
            (calendar) => resources.forCalendar(account, calendar).watch
          )
        ),
      notify: (push) =>
        Effect.gen(function* () {
          const calendar = yield* calendars.byChannel(push.channelId);
          if (calendar === undefined) {
            const owner = yield* calendars.account(
              accountOfChannel(push.channelId)
            );
            if (!owner?.active) {
              return "rejected" as const;
            }
            yield* provider
              .stop(accountOfChannel(push.channelId), {
                id: push.channelId,
                resourceId: push.resourceId,
              })
              .pipe(
                Effect.catchAllCause(() =>
                  Effect.logWarning("unknown calendar channel stop failed")
                ),
                Effect.forkDaemon
              );
            return "stopped" as const;
          }
          if (
            push.resourceId !== calendar.channelResourceId ||
            !sameHash(push.token, calendar.channelTokenHash)
          ) {
            return "rejected" as const;
          }
          if (push.state === "sync") {
            return "handshake" as const;
          }
          yield* fleet.sync(calendar);
          return "enqueued" as const;
        }).pipe(Effect.withSpan("CalendarSync.notify")),
      extendWindows: () =>
        Effect.gen(function* () {
          const due = yield* calendars.windowsEndingBefore(
            new Date(
              (yield* Clock.currentTimeMillis) +
                Duration.toMillis(EXTEND_BEFORE)
            )
          );
          yield* Effect.forEach(due, calendars.clearCursor, { discard: true });
          yield* Effect.forEach(due, fleet.sync, { discard: true });
          const accounts = new Set(
            (yield* calendars.syncable()).map(({ accountId }) => accountId)
          );
          yield* Effect.forEach(
            accounts,
            (accountId) =>
              jobs.enqueue({ _tag: "CalendarBackfill", accountId }),
            { discard: true }
          );
          return due.length;
        }).pipe(Effect.withSpan("CalendarSync.extendWindows")),
      renewWatches: () =>
        runner
          .renewDue(fleet)
          .pipe(Effect.withSpan("CalendarSync.renewWatches")),
      sweepStale: () =>
        Effect.gen(function* () {
          const swept = yield* runner.sweepStale(fleet);
          const granted = yield* calendars.grantedWithoutCalendars();
          yield* Effect.forEach(
            granted,
            (accountId) =>
              jobs.enqueue({ _tag: "CalendarBackfill", accountId }),
            { discard: true }
          );
          return swept + granted.length;
        }).pipe(Effect.withSpan("CalendarSync.sweepStale")),
    });
  })
).pipe(Layer.provide(SyncRunnerLive));
