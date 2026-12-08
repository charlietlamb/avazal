import { mailMessage, mailMessageBody, mailThread } from "@avazal/db/schema";
import {
  type MailAccountId,
  type MailMessageId,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import { and, eq, inArray, sql } from "drizzle-orm";
import { relabel } from "../../domain/thread-actions";
import type { LabelChange, ProviderMessage } from "../../ports/mail-provider";
import {
  isAutoSubmitted,
  MailMessages,
  MailThreads,
} from "../sealing/sealed-tables";
import type { Sealing, Tx } from "./events";
import { withLocalIntent } from "./pending-changes";

interface Account {
  readonly accountId: MailAccountId;
  readonly organizationId: string;
}

interface NewIds {
  readonly messageId: MailMessageId;
  readonly threadId: string;
}

type MessageChange = "content" | "labels" | "none";

export interface UpsertedMessage {
  readonly change: MessageChange;
  readonly id: MailMessageId;
  readonly providerMessageId: string;
  readonly threadId: string;
}

const sameLabels = (left: readonly string[], right: readonly string[]) => {
  const sorted = [...right].sort();
  return (
    left.length === right.length &&
    [...left].sort().every((label, index) => label === sorted[index])
  );
};

const storedState = async (
  tx: Tx,
  { run, sealed }: Sealing,
  accountId: MailAccountId,
  providerMessageIds: readonly string[]
) => {
  const rows = await tx
    .select({
      accountId: mailMessage.accountId,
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
  const opened = await run(sealed.open(MailMessages, rows));
  return new Map(opened.map((row) => [row.providerMessageId, row]));
};

const firstPerKey = <A>(items: readonly A[], key: (item: A) => string) => {
  const first = new Map<string, A>();
  for (const item of items) {
    if (!first.has(key(item))) {
      first.set(key(item), item);
    }
  }
  return [...first.values()];
};

const lastPerKey = <A>(items: readonly A[], key: (item: A) => string) => [
  ...new Map(items.map((item) => [key(item), item] as const)).values(),
];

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
  { run, sealed }: Sealing,
  account: Account,
  rows: readonly { header: ProviderMessage; ids: NewIds }[]
) => {
  const firstPerThread = firstPerKey(
    rows,
    (row) => row.header.providerThreadId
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
  const threads = await run(
    sealed.seal(
      MailThreads,
      missing.map(({ header, ids }) => ({
        id: ids.threadId,
        organizationId: account.organizationId,
        accountId: account.accountId,
        providerThreadId: header.providerThreadId,
        subject: header.subject,
        snippet: header.snippet,
        lastMessageAt: header.internalDate,
      }))
    )
  );
  const inserted = await tx
    .insert(mailThread)
    .values(threads)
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

interface GmailAddition {
  readonly grantGeneration: string;
  readonly historyId: string;
}

interface Upsert {
  readonly account: Account;
  readonly gmailAdditions?: ReadonlyMap<string, GmailAddition>;
  readonly needsBody: boolean;
  readonly now: Date;
  readonly sealing: Sealing;
  readonly threadIds: ReadonlyMap<string, string>;
  readonly tx: Tx;
}

const written = {
  id: mailMessage.id,
  providerMessageId: mailMessage.providerMessageId,
  threadId: mailMessage.threadId,
};

const needsBodyNow = (needsBody: boolean) =>
  needsBody
    ? sql`${mailMessage.needsBody} OR NOT EXISTS (SELECT 1 FROM ${mailMessageBody} WHERE ${mailMessageBody.messageId} = ${mailMessage.id})`
    : sql`${mailMessage.needsBody}`;

const writeMessages = async (
  upsert: Upsert,
  rows: readonly { header: ProviderMessage; ids: NewIds }[]
) => {
  const { run, sealed } = upsert.sealing;
  const messages = await run(
    sealed.seal(
      MailMessages,
      rows.map(({ header, ids }) => {
        const addition = upsert.gmailAdditions?.get(header.providerMessageId);
        return {
          id: ids.messageId,
          organizationId: upsert.account.organizationId,
          accountId: upsert.account.accountId,
          threadId:
            upsert.threadIds.get(header.providerThreadId) ?? ids.threadId,
          providerMessageId: header.providerMessageId,
          gmailAddedHistoryId: addition?.historyId,
          gmailAddedGrantGeneration: addition?.grantGeneration,
          fromAddress: header.from,
          toAddress: header.to,
          ccAddress: header.cc,
          headers: { ...header.headers },
          subject: header.subject,
          snippet: header.snippet,
          autoSubmitted: isAutoSubmitted(header.headers),
          providerLabels: [...header.labelIds],
          internalDate: header.internalDate,
          syncedAt: upsert.now,
          needsBody: upsert.needsBody,
        };
      })
    )
  );
  return upsert.tx
    .insert(mailMessage)
    .values(messages)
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
        rfc822Lookup: sql`excluded.rfc822_lookup`,
        autoSubmitted: sql`excluded.auto_submitted`,
        providerLabels: sql`excluded.provider_labels`,
        syncedAt: sql`excluded.synced_at`,
        needsBody: needsBodyNow(upsert.needsBody),
      },
    })
    .returning(written);
};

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
  headers: readonly Pick<ProviderMessage, "providerMessageId" | "labelIds">[]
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

export const relabelMessages = async (
  tx: Tx,
  sealing: Sealing,
  account: Account,
  changes: readonly LabelChange[],
  now: Date
) => {
  if (changes.length === 0) {
    return [];
  }
  const byId = new Map(
    changes.map((change) => [change.providerMessageId, change])
  );
  const stored = await tx
    .select({
      providerMessageId: mailMessage.providerMessageId,
      providerLabels: mailMessage.providerLabels,
    })
    .from(mailMessage)
    .where(
      and(
        eq(mailMessage.accountId, account.accountId),
        inArray(mailMessage.providerMessageId, [...byId.keys()])
      )
    );
  const relabeled = await withLocalIntent(
    tx,
    account.accountId,
    stored.flatMap(({ providerMessageId, providerLabels }) => {
      const change = byId.get(providerMessageId);
      return change === undefined
        ? []
        : [
            {
              providerMessageId,
              before: providerLabels,
              labelIds: relabel(providerLabels, change.added, change.removed),
            },
          ];
    }),
    now
  );
  const changed = relabeled.filter(
    ({ before, labelIds }) => !sameLabels(before, labelIds)
  );
  if (changed.length === 0) {
    return [];
  }
  const touched = await touchMessages(
    { tx, sealing, account, now, needsBody: false, threadIds: new Map() },
    changed
  );
  return touched.map(
    (message): UpsertedMessage => ({
      id: toMailMessageId(message.id),
      providerMessageId: message.providerMessageId,
      threadId: message.threadId,
      change: "labels",
    })
  );
};

export const upsertMessages = async (
  tx: Tx,
  sealing: Sealing,
  account: Account,
  headers: readonly ProviderMessage[],
  newIds: readonly NewIds[],
  now: Date,
  needsBody: boolean,
  gmailAdditions?: ReadonlyMap<string, GmailAddition>
) => {
  const rows = lastPerKey(
    headers.flatMap((header, index) => {
      const ids = newIds[index];
      return ids === undefined ? [] : [{ header, ids }];
    }),
    (row) => row.header.providerMessageId
  );
  if (rows.length === 0) {
    return [];
  }
  const stored = await storedState(
    tx,
    sealing,
    account.accountId,
    rows.map(({ header }) => header.providerMessageId)
  );
  const needsSeal = (header: ProviderMessage) =>
    stored.get(header.providerMessageId)?.snippet !== header.snippet;
  const changeOf = (header: ProviderMessage): MessageChange => {
    if (needsSeal(header)) {
      return "content";
    }
    const before = stored.get(header.providerMessageId)?.providerLabels ?? [];
    return sameLabels(before, header.labelIds) ? "none" : "labels";
  };
  const threads = await upsertThreads(tx, sealing, account, rows);
  const upsert: Upsert = {
    tx,
    sealing,
    account,
    now,
    needsBody,
    ...(gmailAdditions && { gmailAdditions }),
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
      : [{ ...message, change: changeOf(header) }];
  });
  return written.map(
    (message): UpsertedMessage => ({
      id: toMailMessageId(message.id),
      providerMessageId: message.providerMessageId,
      threadId: message.threadId,
      change: message.change,
    })
  );
};
