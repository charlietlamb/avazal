import type { ScopeKeys } from "@avazal/crypto/scope-keys";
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
import {
  labelCells,
  labelRowId,
  messageCells,
  messageRowId,
  sealMessage,
  threadCells,
  threadRowId,
} from "./sealed-rows";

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
  keys: ScopeKeys,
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
  return new Map(
    rows.map((row) => [
      row.providerMessageId,
      {
        providerLabels: row.providerLabels,
        ...messageCells.openSome(
          keys,
          messageRowId({ accountId, providerMessageId: row.providerMessageId }),
          { snippet: row.snippet }
        ),
      },
    ])
  );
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

const storedThreads = async (
  tx: Tx,
  accountId: MailAccountId,
  providerThreadIds: readonly string[]
) =>
  tx
    .select({
      id: mailThread.id,
      providerThreadId: mailThread.providerThreadId,
    })
    .from(mailThread)
    .where(
      and(
        eq(mailThread.accountId, accountId),
        inArray(mailThread.providerThreadId, [...providerThreadIds])
      )
    );

const upsertThreads = async (
  tx: Tx,
  keys: ScopeKeys,
  account: Account,
  rows: readonly { header: ProviderMessage; ids: NewIds }[]
) => {
  const firstPerThread = latestPerKey(
    rows,
    (row) => row.header.providerThreadId,
    () => false
  );
  const known = await storedThreads(
    tx,
    account.accountId,
    firstPerThread.map(({ header }) => header.providerThreadId)
  );
  const knownIds = new Set(known.map((thread) => thread.providerThreadId));
  const missing = firstPerThread.filter(
    ({ header }) => !knownIds.has(header.providerThreadId)
  );
  if (missing.length === 0) {
    return known;
  }
  const inserted = await tx
    .insert(mailThread)
    .values(
      missing.map(({ header, ids }) => ({
        id: ids.threadId,
        organizationId: account.organizationId,
        accountId: account.accountId,
        providerThreadId: header.providerThreadId,
        ...threadCells.seal(
          keys,
          threadRowId({
            accountId: account.accountId,
            providerThreadId: header.providerThreadId,
          }),
          { subject: header.subject, snippet: header.snippet }
        ),
        lastMessageAt: header.internalDate,
      }))
    )
    .onConflictDoUpdate({
      target: [mailThread.accountId, mailThread.providerThreadId],
      set: { providerThreadId: sql`excluded.provider_thread_id` },
    })
    .returning({
      id: mailThread.id,
      providerThreadId: mailThread.providerThreadId,
    });
  return [...known, ...inserted];
};

const replaceLabels = async (
  tx: Tx,
  keys: ScopeKeys,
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
        ...labelCells.seal(
          keys,
          labelRowId({ accountId: account.accountId, providerLabelId: tag }),
          { name: tag }
        ),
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

interface Upsert {
  readonly account: Account;
  readonly keys: ScopeKeys;
  readonly needsBody: boolean;
  readonly now: Date;
  readonly threadIds: ReadonlyMap<string, string>;
  readonly tx: Tx;
}

const written = {
  id: mailMessage.id,
  providerMessageId: mailMessage.providerMessageId,
  threadId: mailMessage.threadId,
  inserted: sql<boolean>`(xmax = 0)`,
};

const needsBodyNow = (needsBody: boolean) =>
  needsBody
    ? sql`${mailMessage.needsBody} OR NOT EXISTS (SELECT 1 FROM ${mailMessageBody} WHERE ${mailMessageBody.messageId} = ${mailMessage.id})`
    : sql`${mailMessage.needsBody}`;

const writeMessages = (
  upsert: Upsert,
  rows: readonly { header: ProviderMessage; ids: NewIds }[]
) =>
  upsert.tx
    .insert(mailMessage)
    .values(
      rows.map(({ header, ids }) => ({
        id: ids.messageId,
        organizationId: upsert.account.organizationId,
        accountId: upsert.account.accountId,
        threadId: upsert.threadIds.get(header.providerThreadId) ?? ids.threadId,
        providerMessageId: header.providerMessageId,
        ...sealMessage(
          upsert.keys,
          messageRowId({
            accountId: upsert.account.accountId,
            providerMessageId: header.providerMessageId,
          }),
          {
            fromAddress: header.from,
            toAddress: header.to,
            ccAddress: header.cc,
            headers: { ...header.headers },
            subject: header.subject,
            snippet: header.snippet,
          }
        ),
        providerLabels: [...header.labelIds],
        internalDate: header.internalDate,
        syncedAt: upsert.now,
        needsBody: upsert.needsBody,
      }))
    )
    .onConflictDoUpdate({
      target: [mailMessage.accountId, mailMessage.providerMessageId],
      set: {
        fromAddress: sql`excluded.from_address`,
        toAddress: sql`excluded.to_address`,
        ccAddress: sql`excluded.cc_address`,
        headers: sql`excluded.headers`,
        subject: sql`excluded.subject`,
        snippet: sql`excluded.snippet`,
        searchTerms: sql`excluded.search_terms`,
        fromLookup: sql`excluded.from_lookup`,
        rfc822Lookup: sql`excluded.rfc822_lookup`,
        autoSubmitted: sql`excluded.auto_submitted`,
        providerLabels: sql`excluded.provider_labels`,
        syncedAt: sql`excluded.synced_at`,
        needsBody: needsBodyNow(upsert.needsBody),
      },
    })
    .returning(written);

interface LabelGroup {
  readonly labels: readonly string[];
  readonly providerMessageIds: string[];
}

const touchGroup = (upsert: Upsert, group: LabelGroup) =>
  upsert.tx
    .update(mailMessage)
    .set({
      providerLabels: [...group.labels],
      syncedAt: upsert.now,
      needsBody: needsBodyNow(upsert.needsBody),
    })
    .where(
      and(
        eq(mailMessage.accountId, upsert.account.accountId),
        inArray(mailMessage.providerMessageId, group.providerMessageIds)
      )
    )
    .returning(written);

const touchMessages = async (
  upsert: Upsert,
  headers: readonly ProviderMessage[]
) => {
  const byLabels = new Map<string, LabelGroup>();
  for (const header of headers) {
    const key = JSON.stringify(header.labelIds);
    const group = byLabels.get(key) ?? {
      labels: header.labelIds,
      providerMessageIds: [],
    };
    group.providerMessageIds.push(header.providerMessageId);
    byLabels.set(key, group);
  }
  const touched: Awaited<ReturnType<typeof touchGroup>> = [];
  for (const group of byLabels.values()) {
    touched.push(...(await touchGroup(upsert, group)));
  }
  return touched;
};

export const upsertMessages = async (
  tx: Tx,
  keys: ScopeKeys,
  account: Account,
  headers: readonly ProviderMessage[],
  newIds: readonly NewIds[],
  now: Date,
  needsBody: boolean
) => {
  const rows = latestPerKey(
    headers.flatMap((header, index) => {
      const ids = newIds[index];
      return ids === undefined ? [] : [{ header, ids }];
    }),
    (row) => row.header.providerMessageId,
    () => true
  );
  if (rows.length === 0) {
    return [];
  }
  const stored = await storedState(
    tx,
    keys,
    account.accountId,
    rows.map(({ header }) => header.providerMessageId)
  );
  const needsSeal = (header: ProviderMessage) =>
    stored.get(header.providerMessageId)?.snippet !== header.snippet;
  const differs = (header: ProviderMessage) => {
    const before = stored.get(header.providerMessageId);
    return (
      before === undefined ||
      before.snippet !== header.snippet ||
      !sameLabels(before.providerLabels, header.labelIds)
    );
  };
  const threads = await upsertThreads(tx, keys, account, rows);
  const upsert: Upsert = {
    tx,
    keys,
    account,
    now,
    needsBody,
    threadIds: new Map(
      threads.map((thread) => [thread.providerThreadId, thread.id])
    ),
  };
  const toWrite = rows.filter(({ header }) => needsSeal(header));
  const toTouch = rows
    .filter(({ header }) => !needsSeal(header))
    .map(({ header }) => header);
  const messages = [
    ...(toWrite.length === 0 ? [] : await writeMessages(upsert, toWrite)),
    ...(toTouch.length === 0 ? [] : await touchMessages(upsert, toTouch)),
  ];
  const headerById = new Map(
    rows.map(({ header }) => [header.providerMessageId, header])
  );
  const written = messages.flatMap((message) => {
    const header = headerById.get(message.providerMessageId);
    return header === undefined
      ? []
      : [{ ...message, header, changed: differs(header) }];
  });
  const changed = written.filter((message) => message.changed);
  if (changed.length > 0) {
    await replaceLabels(tx, keys, account, changed);
  }
  return written.map((message) => ({
    id: toMailMessageId(message.id),
    providerMessageId: message.providerMessageId,
    threadId: message.threadId,
    inserted: message.inserted,
    changed: message.changed,
  }));
};
