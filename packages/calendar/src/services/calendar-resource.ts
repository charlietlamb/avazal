import { createHash, randomBytes, randomUUID } from "node:crypto";
import { ContactJobs } from "@avazal/contacts/contact-jobs";
import { Transient } from "@avazal/google-sync/errors";
import {
  type SyncResource,
  SyncSignal,
  SyncState,
} from "@avazal/google-sync/sync-resource";
import type { MailAccountId } from "@avazal/mail/account";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import { Clock, Effect, Option } from "effect";
import { type CalendarEventChange, changeOf } from "../domain/calendar-event";
import {
  type CalendarError,
  CalendarProvider,
  type EventsPage,
  type SyncTokenExpired,
} from "../ports/calendar-provider";
import {
  type CalendarAccount,
  type CalendarCursor,
  Calendars,
  calendarResource,
  type StoredCalendar,
} from "../repositories/calendars";
import { CalendarEvents } from "../repositories/events";
import { CalendarConfig } from "./google-calendar";

const DAY_MS = 86_400_000;
const DAYS_BACK = 30;
const DAYS_AHEAD = 180;

interface SyncWindow {
  readonly windowEnd: Date;
  readonly windowStart: Date;
}

// Day-aligned so every page of one listing sends the same timeMin/timeMax.
const syncWindow = (nowMillis: number): SyncWindow => {
  const day = Math.floor(nowMillis / DAY_MS) * DAY_MS;
  return {
    windowStart: new Date(day - DAYS_BACK * DAY_MS),
    windowEnd: new Date(day + DAYS_AHEAD * DAY_MS),
  };
};

export const hashChannelToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

type CalendarChanges = readonly CalendarEventChange[];

export type CalendarResource = SyncResource<
  CalendarCursor,
  CalendarChanges,
  CalendarError,
  SyncTokenExpired
>;

const pageOf = (
  page: EventsPage,
  calendar: StoredCalendar,
  window: SyncWindow
) => ({
  changes: page.items.map((item) => changeOf(item, calendar.timeZone)),
  cursor: Option.map(
    page.nextSyncToken,
    (syncToken): CalendarCursor => ({
      windowStart: window.windowStart,
      windowEnd: window.windowEnd,
      syncToken,
    })
  ),
  next: page.nextPageToken,
  size: page.items.length,
});

const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

export const makeCalendarResources = Effect.gen(function* () {
  const provider = yield* CalendarProvider;
  const calendars = yield* Calendars;
  const events = yield* CalendarEvents;
  const config = yield* CalendarConfig;
  const mailboxes = yield* MailAccounts;
  const contactJobs = yield* ContactJobs;

  const projectMeetings = (accountId: string, syncedAt: Date) =>
    contactJobs
      .enqueue({
        _tag: "ProjectMeetings",
        accountId: accountId as MailAccountId,
        syncedAt,
      })
      .pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("meeting projection not queued").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        )
      );

  const signals = (account: CalendarAccount) => (signal: SyncSignal) =>
    SyncSignal.$match(signal, {
      Revoked: () =>
        Effect.flatMap(now, (at) =>
          mailboxes.applySignal(
            account.accountId as MailAccountId,
            { _tag: "AuthRevoked" },
            at
          )
        ).pipe(Effect.asVoid),
      Failed: ({ reason }) =>
        Effect.logWarning("calendar sync failed").pipe(
          Effect.annotateLogs({ accountId: account.accountId, reason })
        ),
      Succeeded: () => Effect.void,
    });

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

  const watch = (calendar: StoredCalendar) =>
    Option.match(config.webhookUrl, {
      onNone: () => Effect.void,
      onSome: (address) =>
        Effect.gen(function* () {
          yield* stopChannel(calendar);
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
            yield* now
          );
        }),
    });

  const forCalendar = (
    account: CalendarAccount,
    calendar: StoredCalendar
  ): CalendarResource => {
    const state: Option.Option<SyncState<CalendarCursor>> =
      account.active && calendar.selected
        ? Option.some(
            calendar.cursor
              ? SyncState.Live({ cursor: calendar.cursor })
              : SyncState.NeverSynced()
          )
        : Option.none();
    return {
      resource: calendarResource(calendar.googleId),
      state: Effect.succeed(state),
      full: (pageToken) =>
        Effect.gen(function* () {
          const window = syncWindow(yield* Clock.currentTimeMillis);
          const page = yield* provider.events(
            calendar.accountId,
            calendar.googleId,
            {
              _tag: "Window",
              timeMin: window.windowStart,
              timeMax: window.windowEnd,
            },
            pageToken
          );
          return pageOf(page, calendar, window);
        }).pipe(
          Effect.catchTag("SyncTokenExpired", () =>
            Effect.fail(
              new Transient({ reason: "window listing reported 410" })
            )
          )
        ),
      incremental: (cursor, pageToken) =>
        Effect.map(
          provider.events(
            calendar.accountId,
            calendar.googleId,
            { _tag: "SyncToken", syncToken: cursor.syncToken },
            pageToken
          ),
          (page) => pageOf(page, calendar, cursor)
        ),
      apply: ({ changes, cursor, reset }) =>
        Effect.flatMap(now, (at) =>
          events
            .apply(
              calendar,
              { changes, cursor: Option.getOrUndefined(cursor), reset },
              at
            )
            .pipe(
              Effect.zipRight(
                // Every finished listing reprojects, so sweeps retry lost jobs.
                changes.length > 0 || reset || Option.isSome(cursor)
                  ? projectMeetings(calendar.accountId, at)
                  : Effect.void
              )
            )
        ),
      isCursorExpired: (error): error is SyncTokenExpired =>
        error._tag === "SyncTokenExpired",
      watch: watch(calendar),
      stopWatch: Effect.zipRight(
        stopChannel(calendar),
        Effect.flatMap(now, (at) => calendars.setChannel(calendar, null, at))
      ),
      signal: signals(account),
    };
  };

  return { forCalendar, projectMeetings, signals };
});
