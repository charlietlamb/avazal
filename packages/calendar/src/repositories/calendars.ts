import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { calendarCalendar, mailAccount } from "@avazal/db/schema";
import {
  GMAIL_SCOPE_MISSING,
  SYNCING_STATUSES,
} from "@avazal/mail/domain/account";
import { connectedViewerAccountIds } from "@avazal/mail/repositories/viewer";
import { CalendarView } from "@avazal/schema/calendar/api";
import { makeId } from "@avazal/schema/ids/make-id";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { hasCapability } from "@avazal/schema/providers/capability";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  not,
  notExists,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import type { CalendarListEntry } from "../ports/calendar-provider";
import { CalendarCalendars } from "./sealed-calendar";

const compareText = (a: string, b: string) => a.localeCompare(b);

export interface CalendarCursor {
  readonly syncToken: string;
  readonly windowEnd: Date;
  readonly windowStart: Date;
}

export const cursorColumns = (cursor: CalendarCursor | null) => ({
  syncToken: cursor?.syncToken ?? null,
  syncWindowStart: cursor?.windowStart ?? null,
  syncWindowEnd: cursor?.windowEnd ?? null,
});

export const sameCursor = (
  stored: CalendarCursor | undefined,
  next: CalendarCursor
) =>
  stored?.syncToken === next.syncToken &&
  stored.windowStart.getTime() === next.windowStart.getTime() &&
  stored.windowEnd.getTime() === next.windowEnd.getTime();

export const cursorUnchanged = (cursor: CalendarCursor | undefined) =>
  cursor
    ? eq(calendarCalendar.syncToken, cursor.syncToken)
    : or(
        isNull(calendarCalendar.syncToken),
        isNull(calendarCalendar.syncWindowStart),
        isNull(calendarCalendar.syncWindowEnd)
      );

export interface CalendarAccount {
  readonly accountId: MailAccountId;
  readonly active: boolean;
  readonly organizationId: string;
  readonly scope: string | null;
}

export interface StoredCalendar {
  readonly accountId: MailAccountId;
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

interface ChannelCalendar extends StoredCalendar {
  readonly channelTokenHash: string | null;
}

interface ChannelRecord {
  readonly expiresAt: Date;
  readonly id: string;
  readonly resourceId: string;
  readonly tokenHash: string;
}

export interface CalendarsShape {
  readonly account: (
    accountId: MailAccountId
  ) => Effect.Effect<CalendarAccount | undefined>;
  readonly byChannel: (
    channelId: string
  ) => Effect.Effect<ChannelCalendar | undefined>;
  readonly clearCursor: (calendar: StoredCalendar) => Effect.Effect<void>;
  readonly find: (
    accountId: MailAccountId,
    googleId: string
  ) => Effect.Effect<StoredCalendar | undefined>;
  readonly forViewer: (
    viewer: Session
  ) => Effect.Effect<readonly CalendarView[]>;
  readonly granted: () => Effect.Effect<readonly MailAccountId[]>;
  readonly grantedWithoutCalendars: () => Effect.Effect<
    readonly MailAccountId[]
  >;
  readonly list: (
    accountId: MailAccountId
  ) => Effect.Effect<readonly StoredCalendar[]>;
  readonly purgeDisconnected: () => Effect.Effect<readonly MailAccountId[]>;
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
    readonly { readonly accountId: MailAccountId; readonly googleId: string }[]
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
  watchExpiresAt: calendarCalendar.watchExpiresAt,
  syncToken: calendarCalendar.syncToken,
  syncWindowStart: calendarCalendar.syncWindowStart,
  syncWindowEnd: calendarCalendar.syncWindowEnd,
};

interface Row extends Omit<ChannelCalendar, "accountId" | "cursor"> {
  readonly accountId: string;
  readonly syncToken: string | null;
  readonly syncWindowEnd: Date | null;
  readonly syncWindowStart: Date | null;
}

const stored = ({
  accountId,
  syncToken,
  syncWindowStart,
  syncWindowEnd,
  ...row
}: Row): ChannelCalendar => ({
  ...row,
  accountId: toMailAccountId(accountId),
  cursor:
    syncToken !== null && syncWindowStart !== null && syncWindowEnd !== null
      ? { syncToken, windowStart: syncWindowStart, windowEnd: syncWindowEnd }
      : undefined,
});

export const CalendarsLive = Layer.effect(
  Calendars,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const storedWhere = (span: string, where: SQL | undefined) =>
      Effect.promise(() =>
        db.select(columns).from(calendarCalendar).where(where)
      ).pipe(
        Effect.map((rows) => rows.map(stored)),
        Effect.withSpan(span)
      );

    const list = (accountId: MailAccountId) =>
      storedWhere("Calendars.list", eq(calendarCalendar.accountId, accountId));

    const grantedAccounts = (withoutCalendars: boolean) =>
      Effect.promise(() =>
        db
          .select({ id: mailAccount.id, scope: mailAccount.scope })
          .from(mailAccount)
          .where(
            and(
              or(
                inArray(mailAccount.status, [...SYNCING_STATUSES]),
                and(
                  eq(mailAccount.status, "ReauthRequired"),
                  eq(mailAccount.statusReason, GMAIL_SCOPE_MISSING)
                )
              ),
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
            .map((row) => toMailAccountId(row.id))
        ),
        Effect.withSpan("Calendars.granted", {
          attributes: { withoutCalendars },
        })
      );

    return Calendars.of({
      account: (accountId) =>
        Effect.promise(() =>
          db
            .select({
              organizationId: mailAccount.organizationId,
              scope: mailAccount.scope,
              status: mailAccount.status,
              statusReason: mailAccount.statusReason,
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
                  active:
                    SYNCING_STATUSES.some((status) => status === row.status) ||
                    (row.status === "ReauthRequired" &&
                      row.statusReason === GMAIL_SCOPE_MISSING &&
                      hasCapability(row.scope, "calendar")),
                }
              : undefined
          ),
          Effect.withSpan("Calendars.account")
        ),
      forViewer: (viewer) =>
        Effect.promise(() =>
          db
            .select({
              id: calendarCalendar.id,
              organizationId: calendarCalendar.organizationId,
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
              inArray(
                calendarCalendar.accountId,
                connectedViewerAccountIds(db, viewer)
              )
            )
        ).pipe(
          Effect.flatMap((rows) => sealed.open(CalendarCalendars, rows)),
          Effect.map((rows) =>
            rows
              .toSorted(
                (a, b) =>
                  Number(b.primary) - Number(a.primary) ||
                  compareText(a.summary, b.summary) ||
                  compareText(a.id, b.id)
              )
              .map(({ organizationId, ...calendar }) => ({
                ...calendar,
                id: CalendarView.fields.id.make(calendar.id),
                accountId: CalendarView.fields.accountId.make(
                  calendar.accountId
                ),
              }))
          ),
          Effect.withSpan("Calendars.forViewer")
        ),
      setSelected: (viewer, calendarIds) =>
        Effect.promise(() =>
          db.transaction(async (tx) => {
            const owned = inArray(
              calendarCalendar.accountId,
              connectedViewerAccountIds(tx, viewer)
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
        ).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              ...row,
              accountId: toMailAccountId(row.accountId),
            }))
          ),
          Effect.withSpan("Calendars.setSelected")
        ),
      granted: () => grantedAccounts(false),
      grantedWithoutCalendars: () => grantedAccounts(true),
      byChannel: (channelId) =>
        storedWhere(
          "Calendars.byChannel",
          eq(calendarCalendar.channelId, channelId)
        ).pipe(Effect.map(([calendar]) => calendar)),
      clearCursor: (calendar) =>
        Effect.promise(() =>
          db
            .update(calendarCalendar)
            .set(cursorColumns(null))
            .where(eq(calendarCalendar.id, calendar.id))
        ).pipe(Effect.asVoid, Effect.withSpan("Calendars.clearCursor")),
      find: (accountId, googleId) =>
        storedWhere(
          "Calendars.find",
          and(
            eq(calendarCalendar.accountId, accountId),
            eq(calendarCalendar.googleId, googleId)
          )
        ).pipe(Effect.map(([calendar]) => calendar)),
      list,
      purgeDisconnected: () =>
        Effect.promise(() =>
          db
            .delete(calendarCalendar)
            .where(
              inArray(
                calendarCalendar.accountId,
                db
                  .select({ id: mailAccount.id })
                  .from(mailAccount)
                  .where(eq(mailAccount.status, "Disconnected"))
              )
            )
            .returning({ accountId: calendarCalendar.accountId })
        ).pipe(
          Effect.map((rows) => [
            ...new Set(rows.map((row) => toMailAccountId(row.accountId))),
          ]),
          Effect.withSpan("Calendars.purgeDisconnected")
        ),
      replaceList: (account, entries, now) =>
        Effect.gen(function* () {
          const ids = yield* Effect.forEach(entries, () => makeId("ccal"));
          const rows = yield* sealed.seal(
            CalendarCalendars,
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
          );
          yield* Effect.promise(() =>
            db.transaction(async (tx) => {
              const googleIds = entries.map((entry) => entry.googleId);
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
                .values(rows)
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
            })
          );
          return yield* list(account.accountId);
        }).pipe(Effect.withSpan("Calendars.replaceList")),
      setChannel: (calendar, channel, now) =>
        Effect.promise(() =>
          db
            .update(calendarCalendar)
            .set({
              channelId: channel?.id ?? null,
              channelResourceId: channel?.resourceId ?? null,
              channelTokenHash: channel?.tokenHash ?? null,
              watchExpiresAt: channel?.expiresAt ?? null,
              updatedAt: now,
            })
            .where(eq(calendarCalendar.id, calendar.id))
        ).pipe(Effect.asVoid, Effect.withSpan("Calendars.setChannel")),
      stalledBackfills: (before) =>
        storedWhere(
          "Calendars.stalledBackfills",
          and(
            eq(calendarCalendar.selected, true),
            isNull(calendarCalendar.syncToken),
            lt(calendarCalendar.updatedAt, before)
          )
        ),
      syncable: () =>
        storedWhere(
          "Calendars.syncable",
          and(
            eq(calendarCalendar.selected, true),
            isNotNull(calendarCalendar.syncToken)
          )
        ),
      watchesDueBefore: (before) =>
        storedWhere(
          "Calendars.watchesDueBefore",
          and(
            eq(calendarCalendar.selected, true),
            or(
              lt(calendarCalendar.watchExpiresAt, before),
              and(
                isNull(calendarCalendar.watchExpiresAt),
                isNotNull(calendarCalendar.syncToken)
              )
            )
          )
        ),
      windowsEndingBefore: (before) =>
        storedWhere(
          "Calendars.windowsEndingBefore",
          and(
            eq(calendarCalendar.selected, true),
            lt(calendarCalendar.syncWindowEnd, before)
          )
        ),
    });
  })
);
