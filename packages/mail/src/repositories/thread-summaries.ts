import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { mailMessage, mailThread } from "@avazal/db/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "./events";
import { MailMessages, MailThreads } from "./sealed-tables";

const bytes = (value: Uint8Array) =>
  Buffer.from(value.buffer, value.byteOffset, value.length);

const latestOfThreads = (tx: Tx, threadIds: readonly string[]) =>
  tx
    .selectDistinctOn([mailMessage.threadId], {
      thread: {
        id: mailThread.id,
        accountId: mailThread.accountId,
        providerThreadId: mailThread.providerThreadId,
        subject: mailThread.subject,
        snippet: mailThread.snippet,
        lastMessageAt: mailThread.lastMessageAt,
      },
      latest: {
        threadId: mailMessage.threadId,
        accountId: mailMessage.accountId,
        providerMessageId: mailMessage.providerMessageId,
        subject: mailMessage.subject,
        snippet: mailMessage.snippet,
        internalDate: mailMessage.internalDate,
      },
    })
    .from(mailMessage)
    .innerJoin(mailThread, eq(mailThread.id, mailMessage.threadId))
    .where(inArray(mailMessage.threadId, [...threadIds]))
    .orderBy(
      mailMessage.threadId,
      sql`'DRAFT' = ANY(${mailMessage.providerLabels})`,
      desc(mailMessage.internalDate)
    );

const changedSummaries = async (
  tx: Tx,
  sealed: SealedTablesAsync,
  threadIds: readonly string[]
) => {
  const rows = await latestOfThreads(tx, threadIds);
  const threads = new Map(
    (
      await sealed.open(
        MailThreads,
        rows.map((row) => row.thread)
      )
    ).map((thread) => [thread.id, thread])
  );
  const latest = await sealed.open(
    MailMessages,
    rows.map((row) => row.latest)
  );
  return sealed.seal(
    MailThreads,
    latest.flatMap((message) => {
      const thread = threads.get(message.threadId);
      if (
        thread === undefined ||
        (message.subject === thread.subject &&
          message.snippet === thread.snippet &&
          message.internalDate.getTime() === thread.lastMessageAt.getTime())
      ) {
        return [];
      }
      return [
        {
          ...thread,
          subject: message.subject,
          snippet: message.snippet,
          lastMessageAt: message.internalDate,
        },
      ];
    })
  );
};

export const refreshThreads = async (
  tx: Tx,
  sealed: SealedTablesAsync,
  threadIds: readonly string[]
) => {
  if (threadIds.length === 0) {
    return;
  }
  const updates = await changedSummaries(tx, sealed, threadIds);
  if (updates.length > 0) {
    await tx.execute(sql`
      UPDATE ${mailThread} SET
        subject = latest.subject,
        snippet = latest.snippet,
        last_message_at = latest.last_message_at
      FROM (VALUES ${sql.join(
        updates.map(
          (update) =>
            sql`(${update.id}, ${bytes(update.subject)}::bytea, ${bytes(update.snippet)}::bytea, ${update.lastMessageAt.toISOString()}::timestamptz)`
        ),
        sql`, `
      )}) AS latest(id, subject, snippet, last_message_at)
      WHERE ${mailThread.id} = latest.id
    `);
  }
  await tx
    .delete(mailThread)
    .where(
      and(
        inArray(mailThread.id, [...threadIds]),
        sql`NOT EXISTS (SELECT 1 FROM ${mailMessage} WHERE ${mailMessage.threadId} = ${mailThread.id})`
      )
    );
};
