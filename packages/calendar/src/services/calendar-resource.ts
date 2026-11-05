import { createHash, randomBytes, randomUUID } from "node:crypto";
import { ContactJobs } from "@avazal/contacts/contact-jobs";
import {
  type SyncResource,
  SyncSignal,
  SyncState,
} from "@avazal/google-sync/sync-resource";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import type { MailAccountId } from "@avazal/schema/mail-events";
import { Transient } from "@avazal/schema/provider-errors";
import {
  Array as Arr,
  Chunk,
  Clock,
  DateTime,
  Effect,
  Option,
  Stream,
} from "effect";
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
  type StoredCalendar,
} from "../repositories/calendars";
import { CalendarEvents } from "../repositories/events";
import { makeCalendarChannels } from "./calendar-channels";
import { CalendarConfig } from "./calendar-config";

const DAY_MS = 86_400_000;
const DAYS_BACK = 30;
const DAYS_AHEAD = 180;

interface SyncWindow {
  readonly windowEnd: Date;
  readonly windowStart: Date;
}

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

export const makeCalendarResources = Effect.gen(function* () {
  const provider = yield* CalendarProvider;
  const calendars = yield* Calendars;
  const events = yield* CalendarEvents;
  const config = yield* CalendarConfig;
  const mailboxes = yield* MailAccounts;
  const contactJobs = yield* ContactJobs;
  const { stopChannel, releaseChannel } = yield* makeCalendarChannels;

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
        Effect.flatMap(DateTime.nowAsDate, (at) =>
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
            yield* DateTime.nowAsDate
          );
        }),
    });

  /* A reset deletes every stored event, so the whole listing is applied in
     one transaction rather than page by page. */
  const listWindow = (calendar: StoredCalendar, window: SyncWindow) =>
    Stream.paginateChunkEffect(undefined, (pageToken: string | undefined) =>
      provider
        .events(
          calendar.accountId,
          calendar.googleId,
          {
            _tag: "Window",
            timeMin: window.windowStart,
            timeMax: window.windowEnd,
          },
          Option.fromNullable(pageToken)
        )
        .pipe(
          Effect.map((page) => [Chunk.of(page), page.nextPageToken] as const)
        )
    ).pipe(Stream.runCollect, Effect.map(Chunk.toReadonlyArray));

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
      resource: `calendar:${calendar.googleId}`,
      state: Effect.succeed(state),
      full: () =>
        Effect.gen(function* () {
          const window = syncWindow(yield* Clock.currentTimeMillis);
          const pages = yield* listWindow(calendar, window);
          return pageOf(
            {
              items: pages.flatMap((page) => page.items),
              nextPageToken: Option.none(),
              nextSyncToken: Option.flatMap(
                Arr.last(pages),
                (page) => page.nextSyncToken
              ),
            },
            calendar,
            window
          );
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
      apply: (batch) =>
        Effect.flatMap(DateTime.nowAsDate, (at) =>
          events.apply(calendar, batch).pipe(
            Effect.zipRight(
              /* Every finished listing reprojects, so sweeps retry lost jobs. */
              batch.changes.length > 0 ||
                batch.reset ||
                Option.isSome(batch.cursor)
                ? projectMeetings(calendar.accountId, at)
                : Effect.void
            )
          )
        ),
      isCursorExpired: (error): error is SyncTokenExpired =>
        error._tag === "SyncTokenExpired",
      watch: watch(calendar),
      stopWatch: releaseChannel(calendar),
      signal: signals(account),
    };
  };

  return { forCalendar, projectMeetings, signals };
});
