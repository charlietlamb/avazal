import {
  storedEventTime,
  storedEventTimeFields,
} from "@avazal/calendar/repositories/event-time-columns";
import { CalendarEventsTable } from "@avazal/calendar/repositories/sealed-calendar";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  mailAccount,
} from "@avazal/db/schema";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import type { Interval } from "@avazal/schema/calendar/scheduling";
import { and, eq, gt, gte, lt, lte, ne, or } from "drizzle-orm";
import { Effect } from "effect";
import type { CalendarBusySource } from "../domain/busy";
import { DAY } from "../domain/interval";

type Db = typeof Database.Service;

const connected = ne(mailAccount.status, "Disconnected");
const isoDate = (millis: number) => new Date(millis).toISOString().slice(0, 10);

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
      ...storedEventTimeFields,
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
  row: Parameters<typeof storedEventTime>[0] & {
    readonly attendees: readonly Attendee[];
    readonly availability: CalendarBusySource["availability"];
    readonly calendarTimeZone: string;
    readonly kind: CalendarBusySource["kind"];
  }
): CalendarBusySource[] => {
  const time = storedEventTime(row);
  return time
    ? [
        {
          availability: row.availability,
          declined: declinedBySelf(row.attendees),
          kind: row.kind,
          time,
          timeZone: row.calendarTimeZone,
        },
      ]
    : [];
};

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
    Effect.promise(() => readSyncedEvents(db, userId, window)).pipe(
      Effect.flatMap((events) => sealed.open(CalendarEventsTable, events)),
      Effect.map((opened) => opened.flatMap(busyOfEvent))
    );
});
