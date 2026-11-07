import { mailMessage, mailThread } from "@avazal/db/schema";
import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { MailMessages, MailThreads } from "../sealing/sealed-tables";
import type { Sealing, Tx } from "../sync/events";
import { hasLabel, isInbound, notDraft } from "./provider-labels";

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
      hasLabel(mailMessage.providerLabels, "DRAFT"),
      desc(mailMessage.internalDate)
    );

const changedSummaries = (
  sealed: Sealing["sealed"],
  rows: Awaited<ReturnType<typeof latestOfThreads>>
) =>
  Effect.gen(function* () {
    const threads = new Map(
      (yield* sealed.open(
        MailThreads,
        rows.map((row) => row.thread)
      )).map((thread) => [thread.id, thread])
    );
    const latest = yield* sealed.open(
      MailMessages,
      rows.map((row) => row.latest)
    );
    return yield* sealed.seal(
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
  });

const m = sql.raw("m");
const labels = sql.raw("m.provider_labels");

const threadMessages = (where: SQL) =>
  sql`FROM ${mailMessage} ${m} WHERE m.thread_id = ${mailThread.id} AND ${where}`;

export const refreshThreadFacts = async (
  tx: Tx,
  threadIds: readonly string[]
) => {
  if (threadIds.length === 0) {
    return;
  }
  await tx
    .update(mailThread)
    .set({
      inInbox: sql`EXISTS (SELECT 1 ${threadMessages(hasLabel(labels, "INBOX"))})`,
      hasUnread: sql`EXISTS (SELECT 1 ${threadMessages(hasLabel(labels, "UNREAD"))})`,
      messageCount: sql`(SELECT count(*)::int ${threadMessages(notDraft(labels))})`,
      latestMessageId: sql`(SELECT m.id ${threadMessages(notDraft(labels))}
        ORDER BY m.delivery_report, m.auto_submitted, m.internal_date DESC, m.id DESC LIMIT 1)`,
      latestInboundMessageId: sql`(SELECT m.id ${threadMessages(sql`${isInbound(labels)} AND NOT m.delivery_report`)}
        ORDER BY m.internal_date DESC, m.id DESC LIMIT 1)`,
    })
    .where(inArray(mailThread.id, [...threadIds]));
};

export const refreshThreads = async (
  tx: Tx,
  { run, sealed }: Sealing,
  threadIds: readonly string[]
) => {
  if (threadIds.length === 0) {
    return;
  }
  const rows = await latestOfThreads(tx, threadIds);
  const updates = await run(changedSummaries(sealed, rows));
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
  await refreshThreadFacts(tx, threadIds);
};
