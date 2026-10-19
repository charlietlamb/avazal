import type { Database } from "@avazal/db/client";
import { mailMessage, mailThread } from "@avazal/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { MailAccountId } from "../domain/account";

type Db = typeof Database.Service;

export interface InboxThread {
  readonly accountId: MailAccountId;
  readonly inboxMessageIds: readonly string[];
  readonly threadId: string;
}

const inInbox = sql`'INBOX' = ANY(${mailMessage.providerLabels})`;

export const inboxThread = async (
  db: Db,
  organizationId: string,
  threadId: string
): Promise<InboxThread | undefined> => {
  const [thread] = await db
    .select({ accountId: mailThread.accountId })
    .from(mailThread)
    .where(
      and(
        eq(mailThread.id, threadId),
        eq(mailThread.organizationId, organizationId)
      )
    );
  if (thread === undefined) {
    return;
  }
  const messages = await db
    .select({ providerMessageId: mailMessage.providerMessageId })
    .from(mailMessage)
    .where(and(eq(mailMessage.threadId, threadId), inInbox));
  return {
    accountId: thread.accountId as MailAccountId,
    inboxMessageIds: messages.map((message) => message.providerMessageId),
    threadId,
  };
};

export const markArchived = (db: Db, thread: InboxThread, now: Date) =>
  db.transaction(async (tx) => {
    if (thread.inboxMessageIds.length > 0) {
      await tx
        .update(mailMessage)
        .set({
          providerLabels: sql`array_remove(${mailMessage.providerLabels}, 'INBOX')`,
        })
        .where(
          and(
            eq(mailMessage.threadId, thread.threadId),
            inArray(mailMessage.providerMessageId, [...thread.inboxMessageIds])
          )
        );
    }
    await tx
      .update(mailThread)
      .set({ archivedAt: now })
      .where(eq(mailThread.id, thread.threadId));
  });
