import {
  mailLabel,
  mailMessage,
  mailMessageBody,
  mailMessageLabel,
  mailThread,
} from "@avazal/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { MailAccountId } from "../domain/account";
import { type MailMessageId, toMailMessageId } from "../domain/events";
import type { ProviderMessage } from "../ports/mail-provider";
import type { Tx } from "./events";

interface Account {
  readonly accountId: MailAccountId;
  readonly organizationId: string;
}

interface NewIds {
  readonly messageId: MailMessageId;
  readonly threadId: string;
}

const tagsOf = (message: ProviderMessage) => [
  message.folder,
  ...(message.unread ? ["unread"] : []),
  ...(message.starred ? ["starred"] : []),
];

const labelId = (accountId: MailAccountId, tag: string) =>
  `mlbl_${accountId.slice("macc_".length)}_${tag}`;

const sameLabels = (left: readonly string[], right: readonly string[]) => {
  const sorted = [...right].sort();
  return (
    left.length === right.length &&
    [...left].sort().every((label, index) => label === sorted[index])
  );
};

const storedState = async (
  tx: Tx,
  accountId: MailAccountId,
  providerMessageIds: readonly string[]
) => {
  const rows = await tx
    .select({
      providerMessageId: mailMessage.providerMessageId,
      providerLabels: mailMessage.providerLabels,
      snippet: mailMessage.snippet,
    })
    .from(mailMessage)
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        inArray(mailMessage.providerMessageId, [...providerMessageIds])
      )
    );
  return new Map(rows.map((row) => [row.providerMessageId, row]));
};

const latestPerKey = <A>(
  items: readonly A[],
  key: (item: A) => string,
  isNewer: (candidate: A, current: A) => boolean
) => {
  const latest = new Map<string, A>();
  for (const item of items) {
    const current = latest.get(key(item));
    if (!current || isNewer(item, current)) {
      latest.set(key(item), item);
    }
  }
  return [...latest.values()];
};

const upsertThreads = (
  tx: Tx,
  account: Account,
  rows: readonly { header: ProviderMessage; ids: NewIds }[]
) =>
  tx
    .insert(mailThread)
    .values(
      latestPerKey(
        rows,
        (row) => row.header.providerThreadId,
        (candidate, current) =>
          candidate.header.internalDate > current.header.internalDate
      ).map(({ header, ids }) => ({
        id: ids.threadId,
        organizationId: account.organizationId,
        accountId: account.accountId,
        providerThreadId: header.providerThreadId,
        subject: header.subject,
        snippet: header.snippet,
        lastMessageAt: header.internalDate,
      }))
    )
    .onConflictDoUpdate({
      target: [mailThread.accountId, mailThread.providerThreadId],
      set: {
        subject: sql`CASE WHEN excluded.last_message_at >= ${mailThread.lastMessageAt} THEN excluded.subject ELSE ${mailThread.subject} END`,
        snippet: sql`CASE WHEN excluded.last_message_at >= ${mailThread.lastMessageAt} THEN excluded.snippet ELSE ${mailThread.snippet} END`,
        lastMessageAt: sql`GREATEST(${mailThread.lastMessageAt}, excluded.last_message_at)`,
      },
    })
    .returning({
      id: mailThread.id,
      providerThreadId: mailThread.providerThreadId,
    });

const replaceLabels = async (
  tx: Tx,
  account: Account,
  messages: readonly { id: string; header: ProviderMessage }[]
) => {
  const tags = [...new Set(messages.flatMap(({ header }) => tagsOf(header)))];
  await tx
    .insert(mailLabel)
    .values(
      tags.map((tag) => ({
        id: labelId(account.accountId, tag),
        organizationId: account.organizationId,
        accountId: account.accountId,
        providerLabelId: tag,
        name: tag,
      }))
    )
    .onConflictDoNothing();
  await tx.delete(mailMessageLabel).where(
    inArray(
      mailMessageLabel.messageId,
      messages.map(({ id }) => id)
    )
  );
  await tx.insert(mailMessageLabel).values(
    messages.flatMap(({ id, header }) =>
      tagsOf(header).map((tag) => ({
        messageId: id,
        labelId: labelId(account.accountId, tag),
        organizationId: account.organizationId,
      }))
    )
  );
};

export const upsertMessages = async (
  tx: Tx,
  account: Account,
  headers: readonly ProviderMessage[],
  newIds: readonly NewIds[],
  now: Date,
  needsBody: boolean
) => {
  const rows = latestPerKey(
    headers.map((header, index) => ({
      header,
      ids: newIds[index] as NewIds,
    })),
    (row) => row.header.providerMessageId,
    () => true
  );
  if (rows.length === 0) {
    return [];
  }
  const stored = await storedState(
    tx,
    account.accountId,
    rows.map(({ header }) => header.providerMessageId)
  );
  const differs = (header: ProviderMessage) => {
    const before = stored.get(header.providerMessageId);
    return (
      before === undefined ||
      before.snippet !== header.snippet ||
      !sameLabels(before.providerLabels, header.labelIds)
    );
  };
  const threads = await upsertThreads(tx, account, rows);
  const threadIds = new Map(
    threads.map((thread) => [thread.providerThreadId, thread.id])
  );
  const messages = await tx
    .insert(mailMessage)
    .values(
      rows.map(({ header, ids }) => ({
        id: ids.messageId,
        organizationId: account.organizationId,
        accountId: account.accountId,
        threadId: threadIds.get(header.providerThreadId) ?? ids.threadId,
        providerMessageId: header.providerMessageId,
        fromAddress: header.from,
        toAddress: header.to,
        ccAddress: header.cc,
        headers: { ...header.headers },
        providerLabels: [...header.labelIds],
        subject: header.subject,
        snippet: header.snippet,
        internalDate: header.internalDate,
        syncedAt: now,
        needsBody,
      }))
    )
    .onConflictDoUpdate({
      target: [mailMessage.accountId, mailMessage.providerMessageId],
      set: {
        snippet: sql`excluded.snippet`,
        providerLabels: sql`excluded.provider_labels`,
        syncedAt: sql`excluded.synced_at`,
        needsBody: sql`${mailMessage.needsBody} OR (excluded.needs_body AND NOT EXISTS (SELECT 1 FROM ${mailMessageBody} WHERE ${mailMessageBody.messageId} = ${mailMessage.id}))`,
      },
    })
    .returning({
      id: mailMessage.id,
      providerMessageId: mailMessage.providerMessageId,
      inserted: sql<boolean>`(xmax = 0)`,
    });
  const headerById = new Map(
    rows.map(({ header }) => [header.providerMessageId, header])
  );
  const written = messages.map((message) => {
    const header = headerById.get(message.providerMessageId) as ProviderMessage;
    return { ...message, header, changed: differs(header) };
  });
  const changed = written.filter((message) => message.changed);
  if (changed.length > 0) {
    await replaceLabels(tx, account, changed);
  }
  return written.map((message) => ({
    id: toMailMessageId(message.id),
    providerMessageId: message.providerMessageId,
    inserted: message.inserted,
    changed: message.changed,
  }));
};
