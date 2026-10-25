import { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import { Database } from "@avazal/db/client";
import { mailMessage, type mailOutbox, mailThread } from "@avazal/db/schema";
import {
  messageCells,
  messageRowId,
  outboxCells,
  threadCells,
  threadRowId,
} from "@avazal/mail/sealed-rows";
import { eq } from "drizzle-orm";
import { Effect } from "effect";

export const mailKeys = (accountId: string) =>
  Effect.flatMap(Keyring, (keyring) =>
    keyring.forScope(mailScope(accountId)).pipe(Effect.orDie)
  );

export const sealedThreads = (
  accountId: string,
  threads: readonly {
    readonly providerThreadId: string;
    readonly snippet: string;
    readonly subject: string;
  }[]
) =>
  Effect.map(mailKeys(accountId), (keys) =>
    threads.map((thread) => ({
      providerThreadId: thread.providerThreadId,
      ...threadCells.seal(
        keys,
        threadRowId({ accountId, providerThreadId: thread.providerThreadId }),
        { subject: thread.subject, snippet: thread.snippet }
      ),
    }))
  );

const openedMessage = (row: typeof mailMessage.$inferSelect) =>
  Effect.map(mailKeys(row.accountId), (keys) =>
    messageCells.open(keys, messageRowId(row), row)
  );

export const withOpenedSubjects = <
  Row extends {
    readonly accountId: string;
    readonly providerMessageId: string;
    readonly subject: Uint8Array;
  },
>(
  rows: readonly Row[]
) =>
  Effect.forEach(
    rows,
    (
      row
    ): Effect.Effect<
      Omit<Row, "subject"> & { readonly subject: string },
      never,
      Keyring
    > =>
      Effect.map(mailKeys(row.accountId), (keys) => ({
        ...row,
        ...messageCells.openSome(keys, messageRowId(row), {
          subject: row.subject,
        }),
      }))
  );

const openRows = (rows: readonly (typeof mailMessage.$inferSelect)[]) =>
  Effect.forEach(rows, (row) =>
    Effect.map(openedMessage(row), (opened) => ({ ...row, ...opened }))
  );

export const messagesOf = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(mailMessage).where(eq(mailMessage.accountId, accountId))
    )
  ).pipe(Effect.flatMap(openRows));

export const messagesWithSubject = (subject: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() => db.select().from(mailMessage))
  ).pipe(
    Effect.flatMap(openRows),
    Effect.map((rows) => rows.filter((row) => row.subject === subject))
  );

export const threadsOf = (accountId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const keys = yield* mailKeys(accountId);
    const rows = yield* Effect.promise(() =>
      db.select().from(mailThread).where(eq(mailThread.accountId, accountId))
    );
    return rows.map((row) => ({
      ...row,
      ...threadCells.open(keys, threadRowId(row), row),
    }));
  });

export const openedOutbox = (row: typeof mailOutbox.$inferSelect) =>
  Effect.map(mailKeys(row.accountId), (keys) =>
    outboxCells.open(keys, row.id, row)
  );

export const holdsText = (bytes: Uint8Array | null, text: string) =>
  bytes !== null && Buffer.from(bytes).includes(text);
