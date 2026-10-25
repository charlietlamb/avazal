import { CalendarEventsTable } from "@avazal/contacts/sealed-calendar";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  calendarHold,
  mailAccount,
} from "@avazal/db/schema";
import {
  type Attendee,
  CalendarDate,
  EventKind,
  type EventTime,
} from "@avazal/schema/calendar";
import { hasCapability } from "@avazal/schema/deliverability";
import { LiveHoldState } from "@avazal/schema/holds";
import type { Interval } from "@avazal/schema/scheduling";
import {
  and,
  eq,
  gt,
  gte,
  inArray,
  lt,
  lte,
  ne,
  notExists,
  or,
} from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { CalendarBusySource } from "../domain/busy";
import { DAY } from "../domain/interval";

type Db = typeof Database.Service;

const isEventKind = Schema.is(EventKind);
const connected = ne(mailAccount.status, "Disconnected");
const isoDate = (millis: number) => new Date(millis).toISOString().slice(0, 10);

export const readGmailAccounts = (db: Db, userId: string) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      scope: mailAccount.scope,
    })
    .from(mailAccount)
    .where(
      and(
        eq(mailAccount.userId, userId),
        eq(mailAccount.provider, "gmail"),
        connected
      )
    );

export const calendarAccount = <
  A extends { readonly scope: Parameters<typeof hasCapability>[0] },
>(
  accounts: readonly A[]
) => accounts.find(({ scope }) => hasCapability(scope, "calendar"));

const eventTimeOf = (row: {
  readonly endDate: string | null;
  readonly endsAt: Date | null;
  readonly startDate: string | null;
  readonly startsAt: Date | null;
  readonly timeZone: string | null;
}): EventTime | undefined => {
  if (row.startsAt && row.endsAt) {
    return {
      _tag: "Timed",
      start: row.startsAt,
      end: row.endsAt,
      timeZone: row.timeZone ?? "UTC",
    };
  }
  if (row.startDate && row.endDate) {
    return {
      _tag: "AllDay",
      startDate: CalendarDate.make(row.startDate),
      endDate: CalendarDate.make(row.endDate),
    };
  }
  return;
};

const declinedBySelf = (attendees: readonly Attendee[]) =>
  attendees.some(
    (attendee) => attendee.self && attendee.responseStatus === "declined"
  );

const readSyncedEvents = (db: Db, userId: string, window: Interval) =>
  db
    .select({
      organizationId: calendarEvent.organizationId,
      calendarId: calendarEvent.calendarId,
      googleId: calendarEvent.googleId,
      startsAt: calendarEvent.startsAt,
      endsAt: calendarEvent.endsAt,
      timeZone: calendarEvent.timeZone,
      startDate: calendarEvent.startDate,
      endDate: calendarEvent.endDate,
      kind: calendarEvent.kind,
      availability: calendarEvent.availability,
      attendees: calendarEvent.attendees,
      calendarTimeZone: calendarCalendar.timeZone,
    })
    .from(calendarEvent)
    .innerJoin(
      calendarCalendar,
      eq(calendarCalendar.id, calendarEvent.calendarId)
    )
    .innerJoin(mailAccount, eq(mailAccount.id, calendarEvent.accountId))
    .where(
      and(
        eq(mailAccount.userId, userId),
        connected,
        eq(calendarCalendar.selected, true),
        or(
          and(
            lt(calendarEvent.startsAt, new Date(window.end)),
            gt(calendarEvent.endsAt, new Date(window.start))
          ),
          and(
            lte(calendarEvent.startDate, isoDate(window.end + DAY)),
            gte(calendarEvent.endDate, isoDate(window.start - DAY))
          )
        )
      )
    );

const busyOfEvent = (
  row: Parameters<typeof eventTimeOf>[0] & {
    readonly attendees: readonly Attendee[];
    readonly availability: CalendarBusySource["availability"];
    readonly calendarTimeZone: string;
    readonly kind: string;
  }
): CalendarBusySource[] => {
  const time = eventTimeOf(row);
  return time
    ? [
        {
          availability: row.availability,
          declined: declinedBySelf(row.attendees),
          kind: isEventKind(row.kind) ? row.kind : "default",
          time,
          timeZone: row.calendarTimeZone,
        },
      ]
    : [];
};

const readUnsyncedHolds = (db: Db, userId: string, window: Interval) =>
  db
    .select({ start: calendarHold.slotStart, end: calendarHold.slotEnd })
    .from(calendarHold)
    .where(
      and(
        eq(calendarHold.userId, userId),
        inArray(calendarHold.state, LiveHoldState.literals),
        lt(calendarHold.slotStart, new Date(window.end)),
        gt(calendarHold.slotEnd, new Date(window.start)),
        notExists(
          db
            .select({ id: calendarEvent.id })
            .from(calendarEvent)
            .where(eq(calendarEvent.holdId, calendarHold.id))
        )
      )
    );

const holdBusy = (
  holds: Awaited<ReturnType<typeof readUnsyncedHolds>>
): CalendarBusySource[] =>
  holds.map(
    ({ start, end }): CalendarBusySource => ({
      availability: "busy",
      declined: false,
      kind: "avazalHold",
      time: { _tag: "Timed", start, end, timeZone: "UTC" },
      timeZone: "UTC",
    })
  );

export type CalendarBusy = (
  userId: string,
  window: Interval
) => Effect.Effect<CalendarBusySource[]>;

export const calendarBusy: Effect.Effect<
  CalendarBusy,
  never,
  Database | SealedTables
> = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (userId, window) =>
    Effect.gen(function* () {
      const [events, holds] = yield* Effect.promise(() =>
        Promise.all([
          readSyncedEvents(db, userId, window),
          readUnsyncedHolds(db, userId, window),
        ])
      );
      const opened = yield* sealed.open(CalendarEventsTable, events);
      return [...opened.flatMap(busyOfEvent), ...holdBusy(holds)];
    });
});
