import { calendarEvent, contactInteraction } from "@avazal/db/schema";
import { Attendee } from "@avazal/schema/calendar";
import { and, eq, sql } from "drizzle-orm";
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
  return rows.map((row) => ({
    id: `${sourcePrefix(accountId)}${row.googleId}`,
    at: row.startsAt ?? new Date(`${row.startDate}T00:00:00Z`),
    attendees: decodeAttendees(row.attendees),
    organizer: row.organizer,
    private: row.private,
  }));
};

/* Replaces this account's Met rows; returns addresses that lost a meeting. */
export const replaceMeetings = async (
  db: Db,
  owner: Owner,
  accountId: string,
  observed: readonly ObservedInteraction[]
) => {
  const removed = await db
    .delete(contactInteraction)
    .where(
      and(
        eq(contactInteraction.organizationId, owner.organizationId),
        eq(contactInteraction.userId, owner.userId),
        eq(contactInteraction.kind, "Met"),
        sql`starts_with(${contactInteraction.sourceId}, ${sourcePrefix(accountId)})`
      )
    )
    .returning({ address: contactInteraction.address });
  await insertInteractions(db, owner, observed);
  return new Set(removed.map((row) => row.address));
};
