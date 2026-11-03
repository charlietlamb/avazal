import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarEvent,
  contact,
  contactEmail,
  contactInteraction,
  mailThread,
} from "@avazal/db/schema";
import { MAIL_EVENTS_CHANNEL } from "@avazal/mail/event-log";
import { MailThreads } from "@avazal/mail/sealed-tables";
import type {
  ContactDetail,
  ContactId,
  ContactPatch,
  ContactSummary,
} from "@avazal/schema/contacts";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { interactionIsWithOneOf } from "./addresses";
import {
  displayName,
  emailColumns,
  lastInteractionAt,
  strengthRank,
} from "./contacts";
import type { Db, Sealed } from "./interactions";
import { meetingSourceId } from "./meetings";
import { CalendarEventsTable } from "./sealed-calendar";
import { ContactEmails, Contacts } from "./sealed-tables";

const RECENT = 5;

const ownedBy = (owner: Session) =>
  and(
    eq(contact.organizationId, owner.organizationId),
    eq(contact.userId, owner.userId)
  );

const summaryColumns = {
  id: contact.id,
  organizationId: contact.organizationId,
  name: contact.name,
  nameOverride: contact.nameOverride,
  photoUrl: contact.photoUrl,
  company: contact.company,
  title: contact.title,
  strength: contact.strength,
  pinned: contact.pinned,
  lastInteractionAt: lastInteractionAt(),
};

const addressesOf = (db: Db, sealed: Sealed, contactIds: readonly string[]) =>
  Effect.gen(function* () {
    const rows =
      contactIds.length === 0
        ? []
        : yield* sealed.open(
            ContactEmails,
            yield* Effect.promise(() =>
              db
                .select(emailColumns)
                .from(contactEmail)
                .where(inArray(contactEmail.contactId, [...contactIds]))
            )
          );
    const byContact = Map.groupBy(rows, (row) => row.contactId);
    return (contactId: string) =>
      (byContact.get(contactId) ?? []).map((row) => row.address).toSorted();
  });

type StoredSummary = Pick<
  typeof contact.$inferSelect,
  | "company"
  | "id"
  | "name"
  | "nameOverride"
  | "organizationId"
  | "photoUrl"
  | "pinned"
  | "strength"
  | "title"
> & { readonly lastInteractionAt: Date | null };

const summaries = (db: Db, sealed: Sealed, stored: readonly StoredSummary[]) =>
  Effect.gen(function* () {
    const opened = yield* sealed.open(Contacts, stored);
    const emailsOf = yield* addressesOf(
      db,
      sealed,
      opened.map((row) => row.id)
    );
    return opened.map(({ nameOverride, organizationId, name, ...row }) => {
      const emails = emailsOf(row.id);
      const email = emails[0] ?? "";
      return {
        summary: {
          ...row,
          id: row.id as ContactId,
          name: displayName({ name, nameOverride }) ?? email,
          email,
          strength: row.strength,
        },
        emails,
      };
    });
  });

const listContacts = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  limit: number
): Effect.Effect<readonly ContactSummary[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
        .select(summaryColumns)
        .from(contact)
        .where(and(ownedBy(owner), eq(contact.hidden, false)))
        .orderBy(
          desc(contact.pinned),
          strengthRank(contact.strength),
          sql`${lastInteractionAt()} desc nulls last`,
          contact.id
        )
        .limit(limit)
    );
    return (yield* summaries(db, sealed, rows)).map(({ summary }) => summary);
  });

const recentThreads = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  emails: readonly string[]
) =>
  Effect.gen(function* () {
    const withOneOf = yield* interactionIsWithOneOf(
      sealed,
      owner.organizationId,
      emails
    );
    return yield* Effect.promise(() =>
      db
        .selectDistinct({
          id: mailThread.id,
          accountId: mailThread.accountId,
          providerThreadId: mailThread.providerThreadId,
          subject: mailThread.subject,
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
        .limit(RECENT)
    );
  });

export const latestThreads = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session, emails: readonly string[]) =>
    Effect.gen(function* () {
      if (emails.length === 0) {
        return Option.none();
      }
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
          .limit(1)
      );
      const [thread] = yield* sealed.open(MailThreads, rows);
      return Option.fromNullable(thread).pipe(
        Option.map(({ id, lastMessageAt, snippet, subject }) => ({
          id,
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
        .where(and(ownedBy(owner), eq(contact.id, contactId)))
    );
    const [opened] = yield* summaries(db, sealed, stored);
    const [row] = stored;
    if (opened === undefined || row === undefined) {
      return;
    }
    const { emails, summary } = opened;
    const [threads, meetings] = yield* Effect.all(
      [
        recentThreads(db, sealed, owner, emails),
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
      threads,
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
      if (stored === undefined) {
        return Option.none();
      }
      const threads = yield* sealed.open(MailThreads, stored.threads);
      return Option.some({
        ...stored,
        threads: threads.map(({ id, lastMessageAt, subject }) => ({
          id,
          lastMessageAt,
          subject,
        })),
      });
    });
});

export const contactList = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session, limit: number) =>
    listContacts(db, sealed, owner, limit);
});

const updateContact = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  contactId: string,
  patch: ContactPatch,
  now: Date
) =>
  Effect.gen(function* () {
    const [values] = yield* sealed.seal(Contacts, [
      { id: contactId, organizationId: owner.organizationId, ...patch },
    ]);
    if (values === undefined) {
      return false;
    }
    const rows = yield* Effect.promise(() =>
      db
        .update(contact)
        .set({ ...values, updatedAt: now })
        .where(and(ownedBy(owner), eq(contact.id, contactId)))
        .returning({ id: contact.id })
    );
    return rows.length > 0;
  });

export const contactUpdates = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session, contactId: string, patch: ContactPatch, now: Date) =>
    updateContact(db, sealed, owner, contactId, patch, now);
});

export const notifyContactsChanged = (
  db: Db,
  owner: { readonly organizationId: string; readonly userId: string }
) =>
  db.execute(
    sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${JSON.stringify({
      kind: "contacts",
      organizationId: owner.organizationId,
      userId: owner.userId,
    })})`
  );
