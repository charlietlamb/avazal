import { calendarEvent, contactInteraction } from "@avazal/db/schema";
import { Attendee } from "@avazal/schema/calendar";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { ObservedInteraction } from "../domain/derive-contact";
import type { Meeting } from "../domain/interaction";
import { type Db, insertInteractions, type Owner } from "./interactions";

const decodeAttendees = Schema.decodeUnknownSync(Schema.Array(Attendee));

const sourcePrefix = (accountId: string) => `cal:${accountId}:`;

export const meetingsOf = async (
  db: Db,
  accountId: string
): Promise<readonly Meeting[]> => {
  const rows = await db
    .select({
      googleId: calendarEvent.googleId,
      startsAt: calendarEvent.startsAt,
      startDate: calendarEvent.startDate,
      attendees: calendarEvent.attendees,
      organizer: calendarEvent.organizer,
      private: calendarEvent.private,
    })
    .from(calendarEvent)
    .where(
      and(
        eq(calendarEvent.accountId, accountId),
        eq(calendarEvent.kind, "default")
      )
    );
  // An event shared by two calendars arrives once per calendar.
  const unique = [...new Map(rows.map((row) => [row.googleId, row])).values()];
  return unique.map((row) => ({
    id: `${sourcePrefix(accountId)}${row.googleId}`,
    at: row.startsAt ?? new Date(`${row.startDate}T00:00:00Z`),
    attendees: decodeAttendees(row.attendees),
    organizer: row.organizer,
    private: row.private,
  }));
};

const meetingKey = (row: {
  readonly address: string;
  readonly at: Date;
  readonly displayName: string | null;
  readonly sourceId: string;
}) => `${row.sourceId}|${row.address}|${row.at.getTime()}|${row.displayName}`;

/* Syncs this account's Met rows to `observed`; returns the addresses whose
   meetings changed. */
export const replaceMeetings = async (
  db: Db,
  owner: Owner,
  accountId: string,
  observed: readonly ObservedInteraction[]
) => {
  const scope = and(
    eq(contactInteraction.organizationId, owner.organizationId),
    eq(contactInteraction.userId, owner.userId),
    eq(contactInteraction.kind, "Met"),
    sql`starts_with(${contactInteraction.sourceId}, ${sourcePrefix(accountId)})`
  );
  const existing = await db
    .select({
      address: contactInteraction.address,
      at: contactInteraction.at,
      displayName: contactInteraction.displayName,
      sourceId: contactInteraction.sourceId,
    })
    .from(contactInteraction)
    .where(scope);
  const wanted = new Set(
    observed.map((entry) =>
      meetingKey({ ...entry.interaction, displayName: entry.displayName })
    )
  );
  const kept = new Set(existing.map(meetingKey));
  const stale = existing.filter((row) => !wanted.has(meetingKey(row)));
  const fresh = observed.filter(
    (entry) =>
      !kept.has(
        meetingKey({ ...entry.interaction, displayName: entry.displayName })
      )
  );
  if (stale.length > 0) {
    await db.delete(contactInteraction).where(
      and(
        scope,
        inArray(
          sql<string>`${contactInteraction.sourceId} || '|' || ${contactInteraction.address}`,
          stale.map((row) => `${row.sourceId}|${row.address}`)
        )
      )
    );
  }
  await insertInteractions(db, owner, fresh);
  return new Set(
    [...stale, ...fresh.map((entry) => entry.interaction)].map(
      (row) => row.address
    )
  );
};
