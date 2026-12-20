import { constantTimeEqual } from "@avazal/crypto/constant-time";
import type {
  SyncFleet,
  SyncTrigger,
} from "@avazal/google-sync/domain/sync-resource";
import {
  SyncRunner,
  SyncRunnerLive,
  withSyncSignals,
} from "@avazal/google-sync/services/sync-runner";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { RateLimited, Transient } from "@avazal/schema/providers/errors";
import {
  Clock,
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
import {
  type CalendarError,
  CalendarProvider,
} from "../ports/calendar-provider";
import {
  type CalendarAccount,
  Calendars,
  type StoredCalendar,
} from "../repositories/calendars";
import { hashChannelToken } from "./calendar-channels";
import { CalendarConfig } from "./calendar-config";
import { CalendarJobs } from "./calendar-jobs";
import { makeCalendarResources } from "./calendar-resource";

interface CalendarPush {
  readonly channelId: string;
  readonly resourceId: string;
  readonly state: string;
  readonly token: string | undefined;
}

type CalendarPushOutcome = "enqueued" | "handshake" | "rejected";

const sameHash = (token: string | undefined, hash: string | null) =>
  token !== undefined &&
  hash !== null &&
  constantTimeEqual(hashChannelToken(token), hash);

type JobResult = Effect.Effect<void, RateLimited | Transient>;

const EXTEND_BEFORE = Duration.days(179);

export interface CalendarSyncShape {
  readonly backfill: (accountId: MailAccountId) => JobResult;
  readonly extendWindows: () => Effect.Effect<number, Transient>;
  readonly notify: (
    push: CalendarPush
  ) => Effect.Effect<CalendarPushOutcome, Transient>;
  readonly renewWatch: (
    accountId: MailAccountId,
    calendarId: string
  ) => JobResult;
  readonly renewWatches: () => Effect.Effect<number, Transient>;
  readonly sweepStale: () => Effect.Effect<number, Transient>;
  readonly sync: (
    accountId: MailAccountId,
    calendarId: string,
    trigger: SyncTrigger
  ) => JobResult;
}

export class CalendarSync extends Context.Tag("@avazal/calendar/CalendarSync")<
  CalendarSync,
  CalendarSyncShape
>() {}

export const CalendarSyncLive = Layer.effect(
  CalendarSync,
  Effect.gen(function* () {
    const runner = yield* SyncRunner;
    const calendars = yield* Calendars;
    const provider = yield* CalendarProvider;
    const { webhookUrl } = yield* CalendarConfig;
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
      accountId: MailAccountId,
      name: string,
      body: (account: CalendarAccount) => JobResult
    ): JobResult =>
      Effect.gen(function* () {
        const account = yield* calendars.account(accountId);
        if (account?.active) {
          yield* body(account);
        }
      }).pipe(
        Effect.withSpan(`CalendarSync.${name}`),
        Effect.annotateLogs({ accountId })
      );

    const signalled =
      (
        body: (account: CalendarAccount) => Effect.Effect<void, CalendarError>
      ) =>
      (account: CalendarAccount) =>
        body(account).pipe(withSyncSignals(resources.signals(account)));

    const withCalendar = <E>(
      account: CalendarAccount,
      calendarId: string,
      body: (calendar: StoredCalendar) => Effect.Effect<void, E>
    ) =>
      Effect.flatMap(
        calendars.find(account.accountId, calendarId),
        (calendar) => (calendar?.selected ? body(calendar) : Effect.void)
      );

    return CalendarSync.of({
      backfill: (accountId) =>
        job(
          accountId,
          "backfill",
          signalled((account) =>
            Effect.gen(function* () {
              const entries = yield* provider.calendars(accountId);
              const at = yield* DateTime.nowAsDate;
              const stored = yield* calendars.replaceList(account, entries, at);
              yield* resources.projectMeetings(accountId, at);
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
          )
        ),
      sync: (accountId, calendarId, trigger) =>
        job(accountId, "sync", (account) =>
          withCalendar(account, calendarId, (calendar) =>
            runner.syncNow(resources.forCalendar(account, calendar), trigger)
          )
        ),
      renewWatch: (accountId, calendarId) =>
        job(
          accountId,
          "renewWatch",
          signalled((account) =>
            withCalendar(
              account,
              calendarId,
              (calendar) => resources.forCalendar(account, calendar).watch
            )
          )
        ),
      notify: (push) =>
        Effect.gen(function* () {
          const calendar = yield* calendars.byChannel(push.channelId);
          if (
            calendar === undefined ||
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
          yield* Effect.forEach(
            yield* calendars.granted(),
            (accountId) =>
              jobs.enqueue({ _tag: "CalendarBackfill", accountId }),
            { discard: true }
          );
          return due.length;
        }).pipe(Effect.withSpan("CalendarSync.extendWindows")),
      renewWatches: () =>
        (Option.isSome(webhookUrl)
          ? runner.renewDue(fleet)
          : Effect.succeed(0)
        ).pipe(Effect.withSpan("CalendarSync.renewWatches")),
      sweepStale: () =>
        Effect.gen(function* () {
          const purged = yield* calendars.purgeDisconnected();
          const at = yield* DateTime.nowAsDate;
          yield* Effect.forEach(
            purged,
            (accountId) => resources.projectMeetings(accountId, at),
            { discard: true }
          );
          const swept = yield* runner.sweepStale(fleet);
          const granted = yield* calendars.grantedWithoutCalendars();
          yield* Effect.forEach(
            granted,
            (accountId) =>
              jobs.enqueue({ _tag: "CalendarBackfill", accountId }),
            { discard: true }
          );
          return purged.length + swept + granted.length;
        }).pipe(Effect.withSpan("CalendarSync.sweepStale")),
    });
  })
).pipe(Layer.provide(SyncRunnerLive));
