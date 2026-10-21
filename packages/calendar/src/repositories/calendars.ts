import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  googleSyncState,
  mailAccount,
} from "@avazal/db/schema";
import { makeId } from "@avazal/ids";
import { viewerAccountIds } from "@avazal/mail/viewer";
import type { CalendarView } from "@avazal/schema/calendar-api";
import { hasCapability } from "@avazal/schema/deliverability";
import type { Session } from "@avazal/schema/mail";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  not,
  notExists,
  notInArray,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import type { CalendarListEntry } from "../ports/calendar-provider";

const SYNCING: ReadonlySet<string> = new Set([
  "Backfilling",
  "Live",
  "Degraded",
]);

export const calendarResource = (googleId: string) => `calendar:${googleId}`;

export const CalendarCursor = Schema.Struct({
  syncToken: Schema.String,
  windowStart: Schema.DateFromString,
  windowEnd: Schema.DateFromString,
});
export type CalendarCursor = typeof CalendarCursor.Type;
const decodeCursor = Schema.decodeUnknownOption(CalendarCursor);
export const encodeCursor = Schema.encodeSync(CalendarCursor);

export interface CalendarAccount {
  readonly accountId: string;
  readonly active: boolean;
  readonly organizationId: string;
  readonly scope: string | null;
}

export interface StoredCalendar {
  readonly accountId: string;
  readonly channelId: string | null;
  readonly channelResourceId: string | null;
  readonly cursor: CalendarCursor | undefined;
  readonly googleId: string;
  readonly id: string;
  readonly organizationId: string;
  readonly selected: boolean;
  readonly timeZone: string;
  readonly watchExpiresAt: Date | null;
}

export interface ChannelRecord {
  readonly expiresAt: Date;
  readonly id: string;
  readonly resourceId: string;
  readonly tokenHash: string;
}

export interface CalendarsShape {
  readonly account: (
    accountId: string
  ) => Effect.Effect<CalendarAccount | undefined>;
  readonly byChannel: (
    channelId: string
  ) => Effect.Effect<
    (StoredCalendar & { readonly channelTokenHash: string | null }) | undefined
  >;

  readonly clearCursor: (calendar: StoredCalendar) => Effect.Effect<void>;
  readonly find: (
    accountId: string,
    googleId: string
  ) => Effect.Effect<StoredCalendar | undefined>;
  readonly forViewer: (
    viewer: Session
  ) => Effect.Effect<readonly CalendarView[]>;
  readonly granted: () => Effect.Effect<readonly string[]>;
  readonly grantedWithoutCalendars: () => Effect.Effect<readonly string[]>;
  readonly list: (
    accountId: string
  ) => Effect.Effect<readonly StoredCalendar[]>;
  readonly replaceList: (
    account: CalendarAccount,
    entries: readonly CalendarListEntry[],
    now: Date
  ) => Effect.Effect<readonly StoredCalendar[]>;
  readonly setChannel: (
    calendar: StoredCalendar,
    channel: ChannelRecord | null,
    now: Date
  ) => Effect.Effect<void>;
  readonly setSelected: (
    viewer: Session,
    calendarIds: readonly string[]
  ) => Effect.Effect<
    readonly { readonly accountId: string; readonly googleId: string }[]
  >;
  readonly stalledBackfills: (
    before: Date
  ) => Effect.Effect<readonly StoredCalendar[]>;
  readonly syncable: () => Effect.Effect<readonly StoredCalendar[]>;
  readonly watchesDueBefore: (
    before: Date
  ) => Effect.Effect<readonly StoredCalendar[]>;
  readonly windowsEndingBefore: (
    before: Date
  ) => Effect.Effect<readonly StoredCalendar[]>;
}

export class Calendars extends Context.Tag("@avazal/calendar/Calendars")<
  Calendars,
  CalendarsShape
>() {}

const stateJoin = and(
  eq(googleSyncState.accountId, calendarCalendar.accountId),
  eq(googleSyncState.resource, sql`'calendar:' || ${calendarCalendar.googleId}`)
);

const columns = {
  id: calendarCalendar.id,
  accountId: calendarCalendar.accountId,
  organizationId: calendarCalendar.organizationId,
  googleId: calendarCalendar.googleId,
  selected: calendarCalendar.selected,
  timeZone: calendarCalendar.timeZone,
  channelId: calendarCalendar.channelId,
  channelResourceId: calendarCalendar.channelResourceId,
  channelTokenHash: calendarCalendar.channelTokenHash,
  cursor: googleSyncState.cursor,
  watchExpiresAt: googleSyncState.watchExpiresAt,
};

type Row = {
  [K in keyof typeof columns]: (typeof columns)[K]["_"]["data"] | null;
};

const stored = (
  row: Row
): StoredCalendar & {
  readonly channelTokenHash: string | null;
} => ({
  id: row.id as string,
  accountId: row.accountId as string,
  organizationId: row.organizationId as string,
  googleId: row.googleId as string,
  selected: row.selected ?? false,
  timeZone: row.timeZone as string,
  channelId: row.channelId,
  channelResourceId: row.channelResourceId,
  channelTokenHash: row.channelTokenHash,
  cursor: Option.getOrUndefined(decodeCursor(row.cursor)),
  watchExpiresAt: row.watchExpiresAt,
});

export const CalendarsLive = Layer.effect(
  Calendars,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(run: () => Promise<A>) => Effect.promise(run);
    const select = () =>
      db
        .select(columns)
        .from(calendarCalendar)
        .leftJoin(googleSyncState, stateJoin);

    const list = (accountId: string) =>
      query(() =>
        select().where(eq(calendarCalendar.accountId, accountId))
      ).pipe(
        Effect.map((rows) => rows.map(stored)),
        Effect.withSpan("Calendars.list")
      );

    const grantedAccounts = (withoutCalendars: boolean) =>
      query(() =>
        db
          .select({ id: mailAccount.id, scope: mailAccount.scope })
          .from(mailAccount)
          .where(
            and(
              inArray(mailAccount.status, [...SYNCING]),
              withoutCalendars
                ? notExists(
                    db
                      .select({ id: calendarCalendar.id })
                      .from(calendarCalendar)
                      .where(eq(calendarCalendar.accountId, mailAccount.id))
                  )
                : undefined
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows
            .filter((row) => hasCapability(row.scope, "calendar"))
            .map((row) => row.id)
        ),
        Effect.withSpan("Calendars.granted", {
          attributes: { withoutCalendars },
        })
      );

    return Calendars.of({
      account: (accountId) =>
        query(() =>
          db
            .select({
              organizationId: mailAccount.organizationId,
              scope: mailAccount.scope,
              status: mailAccount.status,
            })
            .from(mailAccount)
            .where(eq(mailAccount.id, accountId))
        ).pipe(
          Effect.map(([row]) =>
            row
              ? {
                  accountId,
                  organizationId: row.organizationId,
                  scope: row.scope,
                  active: SYNCING.has(row.status),
                }
              : undefined
          ),
          Effect.withSpan("Calendars.account")
        ),
      forViewer: (viewer) =>
        query(() =>
          db
            .select({
              id: calendarCalendar.id,
              accountId: calendarCalendar.accountId,
              googleId: calendarCalendar.googleId,
              summary: calendarCalendar.summary,
              color: calendarCalendar.color,
              primary: calendarCalendar.primary,
              selected: calendarCalendar.selected,
              timeZone: calendarCalendar.timeZone,
            })
            .from(calendarCalendar)
            .where(
              inArray(calendarCalendar.accountId, viewerAccountIds(db, viewer))
            )
            .orderBy(
              desc(calendarCalendar.primary),
              asc(calendarCalendar.summary),
              asc(calendarCalendar.id)
            )
        ).pipe(Effect.withSpan("Calendars.forViewer")),
      setSelected: (viewer, calendarIds) =>
        query(() =>
          db.transaction(async (tx) => {
            const owned = inArray(
              calendarCalendar.accountId,
              viewerAccountIds(tx, viewer)
            );
            const chosen =
              calendarIds.length === 0
                ? sql`false`
                : inArray(calendarCalendar.id, [...calendarIds]);
            await tx
              .update(calendarCalendar)
              .set({ selected: false })
              .where(and(owned, not(chosen)));
            return tx
              .update(calendarCalendar)
              .set({ selected: true })
              .where(and(owned, chosen, eq(calendarCalendar.selected, false)))
              .returning({
                accountId: calendarCalendar.accountId,
                googleId: calendarCalendar.googleId,
              });
          })
        ).pipe(Effect.withSpan("Calendars.setSelected")),
      granted: () => grantedAccounts(false),
      grantedWithoutCalendars: () => grantedAccounts(true),
      byChannel: (channelId) =>
        query(() =>
          select().where(eq(calendarCalendar.channelId, channelId))
        ).pipe(
          Effect.map(([row]) => (row ? stored(row) : undefined)),
          Effect.withSpan("Calendars.byChannel")
        ),
      clearCursor: (calendar) =>
        query(() =>
          db
            .update(googleSyncState)
            .set({ cursor: null })
            .where(
              and(
                eq(googleSyncState.accountId, calendar.accountId),
                eq(
                  googleSyncState.resource,
                  calendarResource(calendar.googleId)
                )
              )
            )
        ).pipe(Effect.asVoid, Effect.withSpan("Calendars.clearCursor")),
      find: (accountId, googleId) =>
        query(() =>
          select().where(
            and(
              eq(calendarCalendar.accountId, accountId),
              eq(calendarCalendar.googleId, googleId)
            )
          )
        ).pipe(
          Effect.map(([row]) => (row ? stored(row) : undefined)),
          Effect.withSpan("Calendars.find")
        ),
      list,
      replaceList: (account, entries, now) =>
        Effect.gen(function* () {
          const ids = yield* Effect.forEach(entries, () => makeId("ccal"));
          yield* query(() =>
            db.transaction(async (tx) => {
              const googleIds = entries.map((entry) => entry.googleId);
              await tx
                .delete(googleSyncState)
                .where(
                  and(
                    eq(googleSyncState.accountId, account.accountId),
                    sql`${googleSyncState.resource} LIKE 'calendar:%'`,
                    googleIds.length === 0
                      ? sql`true`
                      : notInArray(
                          googleSyncState.resource,
                          googleIds.map(calendarResource)
                        )
                  )
                );
              await tx
                .delete(calendarCalendar)
                .where(
                  and(
                    eq(calendarCalendar.accountId, account.accountId),
                    googleIds.length === 0
                      ? sql`true`
                      : notInArray(calendarCalendar.googleId, googleIds)
                  )
                );
              if (entries.length === 0) {
                return;
              }
              await tx
                .insert(calendarCalendar)
                .values(
                  entries.map((entry, index) => ({
                    id: ids[index] as string,
                    organizationId: account.organizationId,
                    accountId: account.accountId,
                    googleId: entry.googleId,
                    summary: entry.summary,
                    primary: entry.primary,
                    selected: entry.selected,
                    color: entry.color,
                    timeZone: entry.timeZone,
                    updatedAt: now,
                  }))
                )
                .onConflictDoUpdate({
                  target: [
                    calendarCalendar.accountId,
                    calendarCalendar.googleId,
                  ],
                  set: {
                    summary: sql`excluded.summary`,
                    primary: sql`excluded."primary"`,
                    color: sql`excluded.color`,
                    timeZone: sql`excluded.time_zone`,
                    updatedAt: now,
                  },
                });
              await tx
                .insert(googleSyncState)
                .values(
                  entries.map((entry) => ({
                    accountId: account.accountId,
                    organizationId: account.organizationId,
                    resource: calendarResource(entry.googleId),
                    updatedAt: now,
                  }))
                )
                .onConflictDoNothing();
            })
          );
          return yield* list(account.accountId);
        }).pipe(Effect.withSpan("Calendars.replaceList")),
      setChannel: (calendar, channel, now) =>
        query(() =>
          db.transaction(async (tx) => {
            await tx
              .update(calendarCalendar)
              .set({
                channelId: channel?.id ?? null,
                channelResourceId: channel?.resourceId ?? null,
                channelTokenHash: channel?.tokenHash ?? null,
                updatedAt: now,
              })
              .where(eq(calendarCalendar.id, calendar.id));
            await tx
              .update(googleSyncState)
              .set({
                watchExpiresAt: channel?.expiresAt ?? null,
                updatedAt: now,
              })
              .where(
                and(
                  eq(googleSyncState.accountId, calendar.accountId),
                  eq(
                    googleSyncState.resource,
                    calendarResource(calendar.googleId)
                  )
                )
              );
          })
        ).pipe(Effect.withSpan("Calendars.setChannel")),
      stalledBackfills: (before) =>
        query(() =>
          select().where(
            and(
              eq(calendarCalendar.selected, true),
              isNull(googleSyncState.cursor),
              lt(calendarCalendar.updatedAt, before)
            )
          )
        ).pipe(
          Effect.map((rows) => rows.map(stored)),
          Effect.withSpan("Calendars.stalledBackfills")
        ),
      syncable: () =>
        query(() =>
          select().where(
            and(
              eq(calendarCalendar.selected, true),
              isNotNull(googleSyncState.cursor)
            )
          )
        ).pipe(
          Effect.map((rows) => rows.map(stored)),
          Effect.withSpan("Calendars.syncable")
        ),
      watchesDueBefore: (before) =>
        query(() =>
          select().where(
            and(
              eq(calendarCalendar.selected, true),
              isNotNull(googleSyncState.watchExpiresAt),
              lt(googleSyncState.watchExpiresAt, before)
            )
          )
        ).pipe(
          Effect.map((rows) => rows.map(stored)),
          Effect.withSpan("Calendars.watchesDueBefore")
        ),
      windowsEndingBefore: (before) =>
        query(() =>
          select().where(
            and(
              eq(calendarCalendar.selected, true),
              isNotNull(googleSyncState.cursor),
              sql`(${googleSyncState.cursor}->>'windowEnd')::timestamptz < ${before}`
            )
          )
        ).pipe(
          Effect.map((rows) => rows.map(stored)),
          Effect.withSpan("Calendars.windowsEndingBefore")
        ),
    });
  })
);
