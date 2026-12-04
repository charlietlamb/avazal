import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  contact,
  contactInteraction,
  mailAccount,
  mailMessage,
  mailThread,
} from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import {
  isAutoSubmitted,
  MailMessages,
  MailThreads,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { Contacts } from "../src/repositories/sealing/sealed-tables";
import { insertCalendars, insertEvents } from "./sealed-seed";

export const NOW = new Date("2026-10-21T12:00:00.000Z");
export const hoursAgo = (hours: number) =>
  new Date(NOW.getTime() - hours * 3_600_000);

export interface Mailbox {
  readonly accountId: string;
  readonly email: string;
  readonly organizationId: string;
  readonly userId: string;
}

export const seedMailbox = (
  slug: string,
  email: string,
  organizationId?: string
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const owner = organizationId
      ? yield* seedMember(organizationId, slug)
      : yield* seedOrganization(slug);
    const accountId = `macc_${slug}`;
    yield* Effect.promise(() =>
      db.insert(mailAccount).values({
        id: accountId,
        organizationId: owner.organizationId,
        userId: owner.userId,
        provider: "gmail",
        email,
        status: "Live",
        createdAt: NOW,
        updatedAt: NOW,
      })
    );
    return { accountId, email, ...owner } satisfies Mailbox;
  });

export interface Mail {
  readonly cc?: string;
  readonly from: string;
  readonly headers?: Record<string, string>;
  readonly hoursAgo: number;
  readonly id: string;
  readonly labels?: readonly string[];
  readonly thread: string;
  readonly to: string;
}

export const seedMail = (box: Mailbox, mails: readonly Mail[]) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const owned = {
      organizationId: box.organizationId,
      accountId: box.accountId,
    };
    const threads = yield* sealed.seal(
      MailThreads,
      [...new Set(mails.map((mail) => mail.thread))].map((thread) => ({
        ...owned,
        id: `mthr_${box.accountId}_${thread}`,
        providerThreadId: thread,
        subject: thread,
        snippet: "",
        lastMessageAt: NOW,
      }))
    );
    const messages = yield* sealed.seal(
      MailMessages,
      mails.map((mail) => ({
        ...owned,
        id: `mmsg_${box.accountId}_${mail.id}`,
        threadId: `mthr_${box.accountId}_${mail.thread}`,
        providerMessageId: mail.id,
        fromAddress: mail.from,
        toAddress: mail.to,
        ccAddress: mail.cc ?? "",
        headers: mail.headers ?? {},
        subject: mail.thread,
        snippet: "",
        autoSubmitted: isAutoSubmitted(mail.headers ?? {}),
        providerLabels: [
          ...(mail.labels ??
            (mail.from.includes(box.email) ? ["SENT"] : ["INBOX"])),
        ],
        internalDate: hoursAgo(mail.hoursAgo),
        syncedAt: NOW,
      }))
    );
    yield* Effect.promise(async () => {
      await db.insert(mailThread).values(threads).onConflictDoNothing();
      await db.insert(mailMessage).values(messages);
    });
    return messages.map((message) => message.id);
  });

export const contactsOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(contact).where(eq(contact.userId, userId))
    )
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.flatMap(SealedTables, (sealed) => sealed.open(Contacts, rows))
    ),
    Effect.map((rows) =>
      rows.toSorted(
        (a, b) =>
          Number(a.name === null) - Number(b.name === null) ||
          (a.name ?? "").localeCompare(b.name ?? "")
      )
    )
  );

export const interactionCount = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.$count(contactInteraction, eq(contactInteraction.userId, userId))
    )
  );

export const OWNER = "olive@acme.test";

export const person = (
  email: string,
  responseStatus: Attendee["responseStatus"] = "accepted",
  self = false
): Attendee => ({ email, name: null, responseStatus, self, organizer: false });

export const withOwner = (...attendees: Attendee[]) => [
  person(OWNER, "accepted", true),
  ...attendees,
];

export const seedCalendar = (box: Mailbox) =>
  insertCalendars([
    {
      id: `ccal_${box.accountId}`,
      organizationId: box.organizationId,
      accountId: box.accountId,
      googleId: box.email,
      summary: box.email,
      timeZone: "UTC",
      updatedAt: NOW,
    },
  ]);

export const seedEvent = (
  box: Mailbox,
  googleId: string,
  hours: number,
  attendees: readonly Attendee[],
  isPrivate = false,
  calendar = ""
) =>
  insertEvents([
    {
      id: `cevt_${googleId}${calendar}`,
      organizationId: box.organizationId,
      accountId: box.accountId,
      calendarId: `ccal_${box.accountId}${calendar}`,
      googleId,
      timeKind: "Timed",
      startsAt: hoursAgo(hours),
      endsAt: hoursAgo(hours - 1),
      timeZone: "UTC",
      kind: "default",
      availability: "busy",
      status: "confirmed",
      title: googleId,
      attendees,
      organizer: OWNER,
      private: isPrivate,
    },
  ]);
