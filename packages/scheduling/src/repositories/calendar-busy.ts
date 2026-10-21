import type { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  mailAccount,
} from "@avazal/db/schema";
import {
  type Attendee,
  CalendarDate,
  EventKind,
  type EventTime,
} from "@avazal/schema/calendar";
import type { Interval } from "@avazal/schema/scheduling";
import { and, eq, gt, gte, lt, lte, ne, or } from "drizzle-orm";
import { Schema } from "effect";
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

const declinedBySelf = (attendees: unknown) =>
  (attendees as Attendee[]).some(
    (attendee) => attendee.self && attendee.responseStatus === "declined"
  );

export const readCalendarBusy = (
  db: Db,
  userId: string,
  window: Interval
): Promise<CalendarBusySource[]> =>
  db
    .select({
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
    )
    .then((rows) =>
      rows.flatMap((row) => {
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
      })
    );
