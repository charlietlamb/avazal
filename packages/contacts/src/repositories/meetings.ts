import { CalendarEventsTable } from "@avazal/calendar/repositories/sealed-calendar";
import {
  calendarCalendar,
  calendarEvent,
  contactInteraction,
} from "@avazal/db/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { Effect } from "effect";
import type { ObservedInteraction } from "../domain/derive-contact";
import type { Meeting } from "../domain/interaction";
import { insertInteractions } from "./interactions";
import { ContactInteractions } from "./sealing/sealed-tables";
import type { Db, Owner, Sealed } from "./types";

const sourcePrefix = (accountId: string) => `cal:${accountId}:`;

export const meetingSourceId = sql<string>`'cal:' || ${calendarEvent.accountId} || ':' || ${calendarEvent.googleId}`;

export const meetingsOf = (
  db: Db,
  sealed: Sealed,
  accountId: string
): Effect.Effect<readonly Meeting[]> =>
  Effect.gen(function* () {
    /* An event on several calendars counts once, read from the primary
       calendar's copy, where the user is `self`. */
    const rows = yield* Effect.promise(() =>
      db
        .selectDistinctOn([calendarEvent.googleId], {
          id: meetingSourceId,
          organizationId: calendarEvent.organizationId,
          calendarId: calendarEvent.calendarId,
          googleId: calendarEvent.googleId,
          startsAt: calendarEvent.startsAt,
          startDate: calendarEvent.startDate,
          attendees: calendarEvent.attendees,
          organizer: calendarEvent.organizer,
          private: calendarEvent.private,
        })
        .from(calendarEvent)
        .innerJoin(
          calendarCalendar,
          eq(calendarCalendar.id, calendarEvent.calendarId)
        )
        .where(
          and(
            eq(calendarEvent.accountId, accountId),
            eq(calendarEvent.kind, "default")
          )
        )
        .orderBy(calendarEvent.googleId, desc(calendarCalendar.primary))
    );
    return (yield* sealed.open(CalendarEventsTable, rows)).map((row) => ({
      id: row.id,
      at: row.startsAt ?? new Date(`${row.startDate}T00:00:00Z`),
      attendees: row.attendees,
      organizer: row.organizer,
      private: row.private,
    }));
  });

const meetingKey = (row: {
  readonly address: string;
  readonly at: Date;
  readonly displayName: string | null;
  readonly sourceId: string;
}) => `${row.sourceId}|${row.address}|${row.at.getTime()}|${row.displayName}`;

/* Syncs this account's Met rows to `observed`; returns the addresses whose
   meetings changed. */
export const replaceMeetings = (
  db: Db,
  sealed: Sealed,
  owner: Owner,
  accountId: string,
  observed: readonly ObservedInteraction[]
) =>
  Effect.gen(function* () {
    const scope = and(
      eq(contactInteraction.organizationId, owner.organizationId),
      eq(contactInteraction.userId, owner.userId),
      eq(contactInteraction.kind, "Met"),
      sql`starts_with(${contactInteraction.sourceId}, ${sourcePrefix(accountId)})`
    );
    const stored = yield* Effect.promise(() =>
      db
        .select({
          organizationId: contactInteraction.organizationId,
          userId: contactInteraction.userId,
          kind: contactInteraction.kind,
          address: contactInteraction.address,
          addressLookup: contactInteraction.addressLookup,
          at: contactInteraction.at,
          displayName: contactInteraction.displayName,
          sourceId: contactInteraction.sourceId,
        })
        .from(contactInteraction)
        .where(scope)
    );
    const existing = yield* sealed.open(ContactInteractions, stored);
    const wanted = new Map(
      observed.map((entry) => [
        meetingKey({ ...entry.interaction, displayName: entry.displayName }),
        entry,
      ])
    );
    const kept = new Set(existing.map(meetingKey));
    const stale = existing.filter((row) => !wanted.has(meetingKey(row)));
    const fresh = [...wanted]
      .filter(([key]) => !kept.has(key))
      .map(([, entry]) => entry);
    if (stale.length > 0) {
      yield* Effect.promise(() =>
        db.delete(contactInteraction).where(
          and(
            scope,
            inArray(
              sql<string>`${contactInteraction.sourceId} || '|' || encode(${contactInteraction.addressLookup}, 'hex')`,
              stale.map(
                (row) =>
                  `${row.sourceId}|${Buffer.from(row.addressLookup).toString("hex")}`
              )
            )
          )
        )
      );
    }
    yield* insertInteractions(db, sealed, owner, fresh);
    return new Set(
      [...stale, ...fresh.map((entry) => entry.interaction)].map(
        (row) => row.address
      )
    );
  });
