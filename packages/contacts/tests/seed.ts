import { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  contact,
  contactInteraction,
  mailAccount,
  mailMessage,
  mailThread,
} from "@avazal/db/schema";
import {
  messageRowId,
  sealMessage,
  threadCells,
  threadRowId,
} from "@avazal/mail/sealed-rows";
import type { Attendee } from "@avazal/schema/calendar";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { asc, eq } from "drizzle-orm";
import { Effect } from "effect";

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
    const keys = yield* (yield* Keyring).forScope(mailScope(box.accountId));
    return yield* Effect.promise(async () => {
      const threads = [...new Set(mails.map((mail) => mail.thread))];
      await db
        .insert(mailThread)
        .values(
          threads.map((thread) => ({
            id: `mthr_${box.accountId}_${thread}`,
            organizationId: box.organizationId,
            accountId: box.accountId,
            providerThreadId: thread,
            ...threadCells.seal(
              keys,
              threadRowId({
                accountId: box.accountId,
                providerThreadId: thread,
              }),
              { subject: thread, snippet: "" }
            ),
            lastMessageAt: NOW,
          }))
        )
        .onConflictDoNothing();
      await db.insert(mailMessage).values(
        mails.map((mail) => ({
          id: `mmsg_${box.accountId}_${mail.id}`,
          organizationId: box.organizationId,
          accountId: box.accountId,
          threadId: `mthr_${box.accountId}_${mail.thread}`,
          providerMessageId: mail.id,
          ...sealMessage(
            keys,
            messageRowId({
              accountId: box.accountId,
              providerMessageId: mail.id,
            }),
            {
              fromAddress: mail.from,
              toAddress: mail.to,
              ccAddress: mail.cc ?? "",
              headers: mail.headers ?? {},
              subject: mail.thread,
              snippet: "",
            }
          ),
          providerLabels: [
            ...(mail.labels ??
              (mail.from.includes(box.email) ? ["SENT"] : ["INBOX"])),
          ],
          internalDate: hoursAgo(mail.hoursAgo),
          syncedAt: NOW,
        }))
      );
      return mails.map((mail) => `mmsg_${box.accountId}_${mail.id}`);
    });
  });

export const contactsOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(contact)
        .where(eq(contact.userId, userId))
        .orderBy(asc(contact.name))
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
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(calendarCalendar).values({
        id: `ccal_${box.accountId}`,
        organizationId: box.organizationId,
        accountId: box.accountId,
        googleId: box.email,
        summary: box.email,
        timeZone: "UTC",
        updatedAt: NOW,
      })
    )
  );

export const seedEvent = (
  box: Mailbox,
  googleId: string,
  hours: number,
  attendees: readonly Attendee[],
  isPrivate = false
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(calendarEvent).values({
        id: `cevt_${googleId}`,
        organizationId: box.organizationId,
        accountId: box.accountId,
        calendarId: `ccal_${box.accountId}`,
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
      })
    )
  );
