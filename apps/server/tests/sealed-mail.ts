import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailMessage, mailThread } from "@avazal/db/schema";
import {
  MailMessages,
  MailOutbox,
  MailThreads,
} from "@avazal/mail/sealed-tables";
import { eq } from "drizzle-orm";
import { Effect } from "effect";

export const sealedThreads = (
  accountId: string,
  threads: readonly {
    readonly providerThreadId: string;
    readonly snippet: string;
    readonly subject: string;
  }[]
) =>
  Effect.flatMap(SealedTables, (sealed) =>
    sealed.seal(
      MailThreads,
      threads.map((thread) => ({ accountId, ...thread }))
    )
  );

export const withOpenedSubjects = <
  Row extends {
    readonly accountId: string;
    readonly providerMessageId: string;
    readonly subject: Uint8Array;
  },
>(
  rows: readonly Row[]
) => Effect.flatMap(SealedTables, (sealed) => sealed.open(MailMessages, rows));

const openedMessages = (rows: readonly (typeof mailMessage.$inferSelect)[]) =>
  Effect.flatMap(SealedTables, (sealed) => sealed.open(MailMessages, rows));

export const messagesOf = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(mailMessage).where(eq(mailMessage.accountId, accountId))
    )
  ).pipe(Effect.flatMap(openedMessages));

export const messagesWithSubject = (subject: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() => db.select().from(mailMessage))
  ).pipe(
    Effect.flatMap(openedMessages),
    Effect.map((rows) => rows.filter((row) => row.subject === subject))
  );

export const threadsOf = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(mailThread).where(eq(mailThread.accountId, accountId))
    )
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.flatMap(SealedTables, (sealed) => sealed.open(MailThreads, rows))
    )
  );

export const openedOutboxes = <
  Row extends { readonly accountId: string; readonly id: string },
>(
  rows: readonly Row[]
) => Effect.flatMap(SealedTables, (sealed) => sealed.open(MailOutbox, rows));

export const holdsText = (bytes: Uint8Array | null, text: string) =>
  bytes !== null && Buffer.from(bytes).includes(text);
