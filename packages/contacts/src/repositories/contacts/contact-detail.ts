import { CalendarEventsTable } from "@avazal/calendar/repositories/sealed-calendar";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarEvent,
  contact,
  contactInteraction,
  mailThread,
} from "@avazal/db/schema";
import { MailThreads } from "@avazal/mail/repositories/sealing/sealed-tables";
import type { ContactDetail } from "@avazal/schema/contacts/contacts";
import { MailThreadWireId } from "@avazal/schema/mail/wire-ids";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq, lte } from "drizzle-orm";
import { Effect, Option } from "effect";
import { ownsContact } from "../../access/contact-policy";
import { interactionIsWithOneOf } from "../addresses";
import { meetingSourceId } from "../meetings";
import type { Db, Sealed } from "../types";
import { summaries, summaryColumns } from "./contact-summaries";

const RECENT = 5;

const threadsWithAny = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  emails: readonly string[],
  limit: number
) =>
  Effect.gen(function* () {
    const withOneOf = yield* interactionIsWithOneOf(
      sealed,
      owner.organizationId,
      emails
    );
    const rows = yield* Effect.promise(() =>
      db
        .selectDistinct({
          id: mailThread.id,
          accountId: mailThread.accountId,
          providerThreadId: mailThread.providerThreadId,
          subject: mailThread.subject,
          snippet: mailThread.snippet,
          lastMessageAt: mailThread.lastMessageAt,
        })
        .from(contactInteraction)
        .innerJoin(mailThread, eq(mailThread.id, contactInteraction.threadId))
        .where(
          and(
            eq(contactInteraction.organizationId, owner.organizationId),
            eq(contactInteraction.userId, owner.userId),
            withOneOf
          )
        )
        .orderBy(desc(mailThread.lastMessageAt))
        .limit(limit)
    );
    return yield* sealed.open(MailThreads, rows);
  });

export const latestThreads = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session, emails: readonly string[]) =>
    Effect.gen(function* () {
      if (emails.length === 0) {
        return Option.none();
      }
      const [thread] = yield* threadsWithAny(db, sealed, owner, emails, 1);
      return Option.fromNullable(thread).pipe(
        Option.map(({ id, lastMessageAt, snippet, subject }) => ({
          id: MailThreadWireId.make(id),
          lastMessageAt,
          snippet,
          subject,
        }))
      );
    });
});

const recentMeetings = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  emails: readonly string[],
  now: Date
) =>
  Effect.gen(function* () {
    const withOneOf = yield* interactionIsWithOneOf(
      sealed,
      owner.organizationId,
      emails
    );
    const rows = yield* Effect.promise(() =>
      db
        .select({
          sourceId: contactInteraction.sourceId,
          at: contactInteraction.at,
          event: {
            organizationId: calendarEvent.organizationId,
            calendarId: calendarEvent.calendarId,
            googleId: calendarEvent.googleId,
            title: calendarEvent.title,
          },
        })
        .from(contactInteraction)
        .leftJoin(
          calendarEvent,
          eq(contactInteraction.sourceId, meetingSourceId)
        )
        .where(
          and(
            eq(contactInteraction.organizationId, owner.organizationId),
            eq(contactInteraction.userId, owner.userId),
            eq(contactInteraction.kind, "Met"),
            withOneOf,
            lte(contactInteraction.at, now)
          )
        )
        .orderBy(desc(contactInteraction.at))
        .limit(RECENT * 4)
    );
    const meetings = [
      ...new Map(rows.map((row) => [row.sourceId, row])).values(),
    ].slice(0, RECENT);
    const events = yield* sealed.open(
      CalendarEventsTable,
      meetings.flatMap(({ event }) => (event === null ? [] : [event]))
    );
    const titles = new Map(
      events.map((event) => [
        `${event.calendarId}/${event.googleId}`,
        event.title,
      ])
    );
    return meetings.map(({ at, event }) => ({
      at,
      title:
        event === null
          ? null
          : (titles.get(`${event.calendarId}/${event.googleId}`) ?? null),
    }));
  });

const storedContactDetail = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  contactId: string,
  now: Date
) =>
  Effect.gen(function* () {
    const stored = yield* Effect.promise(() =>
      db
        .select({
          ...summaryColumns,
          typicalReplyHours: contact.typicalReplyHours,
          lastEmailedAt: contact.lastEmailedAt,
          lastMetAt: contact.lastMetAt,
          nextMeetingAt: contact.nextMeetingAt,
        })
        .from(contact)
        .where(and(ownsContact(owner), eq(contact.id, contactId)))
    );
    const [opened] = yield* summaries(db, sealed, stored);
    const [row] = stored;
    if (opened === undefined || row === undefined) {
      return;
    }
    const { emails, summary } = opened;
    const [threads, meetings] = yield* Effect.all(
      [
        threadsWithAny(db, sealed, owner, emails, RECENT),
        recentMeetings(db, sealed, owner, emails, now),
      ],
      { concurrency: "unbounded" }
    );
    return {
      ...summary,
      typicalReplyHours: row.typicalReplyHours,
      lastEmailedAt: row.lastEmailedAt,
      lastMetAt: row.lastMetAt,
      nextMeetingAt: row.nextMeetingAt,
      emails,
      threads: threads.map(({ id, lastMessageAt, subject }) => ({
        id,
        lastMessageAt,
        subject,
      })),
      meetings,
    };
  });

export type ContactDetails = (
  owner: Session,
  contactId: string,
  now: Date
) => Effect.Effect<Option.Option<ContactDetail>>;

export const contactDetails: Effect.Effect<
  ContactDetails,
  never,
  Database | SealedTables
> = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner, contactId, now) =>
    Effect.gen(function* () {
      const stored = yield* storedContactDetail(
        db,
        sealed,
        owner,
        contactId,
        now
      );
      return Option.fromNullable(stored);
    });
});
