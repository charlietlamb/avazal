import type { LoadedKeys } from "@avazal/crypto/scoped-keyring";
import {
  calendarEvent,
  contact,
  contactDisplayName,
  contactEmail,
  contactInteraction,
  mailThread,
} from "@avazal/db/schema";
import { MAIL_EVENTS_CHANNEL } from "@avazal/mail/event-log";
import { threadCells, threadRowId } from "@avazal/mail/sealed-rows";
import type {
  ContactDetail,
  ContactId,
  ContactPatch,
  ContactSummary,
} from "@avazal/schema/contacts";
import type { Session } from "@avazal/schema/mail";
import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { asStrength, lastInteractionAt, strengthRank } from "./contacts";
import type { Db } from "./interactions";
import { meetingSourceId } from "./meetings";

const RECENT = 5;

const ownedBy = (owner: Session) =>
  and(
    eq(contact.organizationId, owner.organizationId),
    eq(contact.userId, owner.userId)
  );

const summaryColumns = {
  id: contact.id,
  name: sql<string | null>`${contactDisplayName(contact)}`,
  email: sql<string>`(select min(${contactEmail.address}) from ${contactEmail} where ${contactEmail.contactId} = ${contact.id})`,
  photoUrl: contact.photoUrl,
  company: contact.company,
  title: contact.title,
  strength: contact.strength,
  pinned: contact.pinned,
  lastInteractionAt: lastInteractionAt(),
};

interface SummaryRow {
  readonly email: string;
  readonly id: string;
  readonly name: string | null;
  readonly strength: string;
}

const toSummary = <Row extends SummaryRow>(row: Row) => ({
  ...row,
  id: row.id as ContactId,
  name: row.name ?? row.email,
  strength: asStrength(row.strength),
});

export const listContacts = async (
  db: Db,
  owner: Session,
  limit: number
): Promise<readonly ContactSummary[]> => {
  const rows = await db
    .select(summaryColumns)
    .from(contact)
    .where(and(ownedBy(owner), eq(contact.hidden, false)))
    .orderBy(
      desc(contact.pinned),
      strengthRank(contact.strength),
      sql`${lastInteractionAt()} desc nulls last`,
      contact.id
    )
    .limit(limit);
  return rows.map(toSummary);
};

const recentThreads = (db: Db, owner: Session, emails: readonly string[]) =>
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
        inArray(contactInteraction.address, [...emails])
      )
    )
    .orderBy(desc(mailThread.lastMessageAt))
    .limit(RECENT);

const recentMeetings = async (
  db: Db,
  owner: Session,
  emails: readonly string[],
  now: Date
) => {
  const rows = await db
    .select({
      sourceId: contactInteraction.sourceId,
      at: contactInteraction.at,
      title: calendarEvent.title,
    })
    .from(contactInteraction)
    .leftJoin(calendarEvent, eq(contactInteraction.sourceId, meetingSourceId))
    .where(
      and(
        eq(contactInteraction.organizationId, owner.organizationId),
        eq(contactInteraction.userId, owner.userId),
        eq(contactInteraction.kind, "Met"),
        inArray(contactInteraction.address, [...emails]),
        lte(contactInteraction.at, now)
      )
    )
    .orderBy(desc(contactInteraction.at))
    .limit(RECENT * 4);
  return [...new Map(rows.map((row) => [row.sourceId, row])).values()]
    .slice(0, RECENT)
    .map(({ at, title }) => ({ at, title }));
};

type StoredThread = Awaited<ReturnType<typeof recentThreads>>[number];

export interface StoredContactDetail extends Omit<ContactDetail, "threads"> {
  readonly threads: readonly StoredThread[];
}

export const openContactDetail = (
  keys: LoadedKeys,
  stored: StoredContactDetail
): ContactDetail => ({
  ...stored,
  threads: stored.threads.map((thread) => ({
    id: thread.id,
    lastMessageAt: thread.lastMessageAt,
    subject: threadCells.openSome(
      keys.of(thread.accountId),
      threadRowId(thread),
      {
        subject: thread.subject,
      }
    ).subject,
  })),
});

export const contactDetail = async (
  db: Db,
  owner: Session,
  contactId: string,
  now: Date
): Promise<StoredContactDetail | undefined> => {
  const [row] = await db
    .select({
      ...summaryColumns,
      typicalReplyHours: contact.typicalReplyHours,
      lastEmailedAt: contact.lastEmailedAt,
      lastMetAt: contact.lastMetAt,
      nextMeetingAt: contact.nextMeetingAt,
    })
    .from(contact)
    .where(and(ownedBy(owner), eq(contact.id, contactId)));
  if (!row) {
    return;
  }
  const emails = (
    await db
      .select({ address: contactEmail.address })
      .from(contactEmail)
      .where(eq(contactEmail.contactId, contactId))
      .orderBy(contactEmail.address)
  ).map((email) => email.address);
  const [threads, meetings] = await Promise.all([
    recentThreads(db, owner, emails),
    recentMeetings(db, owner, emails, now),
  ]);
  return { ...toSummary(row), emails, threads, meetings };
};

export const updateContact = async (
  db: Db,
  owner: Session,
  contactId: string,
  patch: ContactPatch,
  now: Date
) => {
  const rows = await db
    .update(contact)
    .set({ ...patch, updatedAt: now })
    .where(and(ownedBy(owner), eq(contact.id, contactId)))
    .returning({ id: contact.id });
  return rows.length > 0;
};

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
