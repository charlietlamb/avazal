import { Database } from "@avazal/db/client";
import {
  contact,
  contactInteraction,
  mailAccount,
  mailMessage,
  mailThread,
} from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { asc, eq } from "drizzle-orm";
import { Effect } from "effect";

export const NOW = new Date("2026-10-21T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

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
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const threads = [...new Set(mails.map((mail) => mail.thread))];
      await db
        .insert(mailThread)
        .values(
          threads.map((thread) => ({
            id: `mthr_${box.accountId}_${thread}`,
            organizationId: box.organizationId,
            accountId: box.accountId,
            providerThreadId: thread,
            subject: thread,
            snippet: "",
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
          fromAddress: mail.from,
          toAddress: mail.to,
          ccAddress: mail.cc ?? "",
          headers: mail.headers ?? {},
          providerLabels: [
            ...(mail.labels ??
              (mail.from.includes(box.email) ? ["SENT"] : ["INBOX"])),
          ],
          subject: mail.thread,
          snippet: "",
          internalDate: hoursAgo(mail.hoursAgo),
          syncedAt: NOW,
        }))
      );
      return mails.map((mail) => `mmsg_${box.accountId}_${mail.id}`);
    })
  );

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
