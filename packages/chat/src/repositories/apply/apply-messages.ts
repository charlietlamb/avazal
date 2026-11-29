import { chatConversation, chatMember, chatMessage } from "@avazal/db/schema";
import { and, eq, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { Array as Arr, Schema } from "effect";
import type { ChatChangeOf, IncomingMessage } from "../../domain/changes";
import { onBehalfOfPerson } from "../../domain/members/on-behalf";
import { messageKey } from "../../domain/messages/message-key";
import {
  type MessageMerge,
  mergeMessage,
  showsInChannel,
} from "../../domain/messages/message-merge";
import { ChatMessages } from "../sealing/sealed-tables";
import type { ApplyContext } from "./apply-context";
import {
  clearDerived,
  groupByConversation,
  insertDerived,
  type Located,
} from "./apply-derived";
import { adoptEarlyReplies, countReplies, rootOf } from "./apply-replies";

const CHUNK = 1000;

const authorColumns = (message: IncomingMessage) => {
  switch (message.author._tag) {
    case "Member":
      return { authorExternalId: message.author.memberId, appExternalId: null };
    case "App":
      return {
        authorExternalId: message.author.memberId,
        appExternalId: message.author.appId,
      };
    default:
      return { authorExternalId: null, appExternalId: null };
  }
};

const appProfileOf = (message: IncomingMessage) =>
  message.author._tag === "App" ? message.author : null;

const sameContent = Schema.equivalence(Schema.Struct(ChatMessages.cells));

const contentOf = (message: IncomingMessage) => ({
  content: message.content,
  attachments: message.attachments,
  appProfile: appProfileOf(message),
  system: message.system,
});

const keyColumns = (context: ApplyContext, row: Located) => ({
  workspaceId: context.workspaceId,
  conversationId: row.conversationId,
  externalId: row.message.id,
});

const metadataColumns = (context: ApplyContext, row: Located) => ({
  sentAt: row.message.sentAt,
  ...authorColumns(row.message),
  kind: row.message.kind,
  threadRootId: row.message.thread?.rootId ?? null,
  isBroadcast: row.message.thread?.broadcast ?? false,
  restricted: row.message.restricted,
  syncedAt: context.now,
});

const threadColumns = (row: Located) => ({
  isLocked: row.message.thread?.locked ?? false,
  replyCount: row.message.thread?.replyCount ?? 0,
  replyMemberIds: [...(row.message.thread?.replyMemberIds ?? [])],
  latestReplyAt: row.message.thread?.latestReplyAt ?? null,
});

const fullRow = (context: ApplyContext, row: Located) => ({
  ...keyColumns(context, row),
  organizationId: context.organizationId,
  ...metadataColumns(context, row),
  ...threadColumns(row),
  ...contentOf(row.message),
  systemKind: row.message.system?._tag ?? null,
  editedAt: row.message.editedAt,
  isPinned: row.message.pinned ?? false,
});

const forwardThread = {
  isLocked: sql`excluded.is_locked`,
  replyCount: sql`greatest(${chatMessage.replyCount}, excluded.reply_count)`,
  replyMemberIds: sql`case when excluded.reply_count >= ${chatMessage.replyCount} then excluded.reply_member_ids else ${chatMessage.replyMemberIds} end`,
  latestReplyAt: sql`greatest(${chatMessage.latestReplyAt}, excluded.latest_reply_at)`,
};

type StoredMessage = Pick<
  typeof chatMessage.$inferSelect,
  | "workspaceId"
  | "conversationId"
  | "externalId"
  | "sentAt"
  | "editedAt"
  | "deletedAt"
  | "isPinned"
  | "content"
  | "attachments"
  | "appProfile"
  | "system"
  | "authorExternalId"
  | "appExternalId"
  | "kind"
  | "threadRootId"
  | "isBroadcast"
  | "restricted"
  | "isLocked"
  | "replyCount"
  | "replyMemberIds"
  | "latestReplyAt"
>;

const loadStored = async (context: ApplyContext, rows: readonly Located[]) => {
  const stored = new Map<string, StoredMessage>();
  for (const [conversationId, group] of groupByConversation(rows)) {
    const found = await context.tx
      .select({
        workspaceId: chatMessage.workspaceId,
        conversationId: chatMessage.conversationId,
        externalId: chatMessage.externalId,
        sentAt: chatMessage.sentAt,
        editedAt: chatMessage.editedAt,
        deletedAt: chatMessage.deletedAt,
        isPinned: chatMessage.isPinned,
        content: chatMessage.content,
        attachments: chatMessage.attachments,
        appProfile: chatMessage.appProfile,
        system: chatMessage.system,
        authorExternalId: chatMessage.authorExternalId,
        appExternalId: chatMessage.appExternalId,
        kind: chatMessage.kind,
        threadRootId: chatMessage.threadRootId,
        isBroadcast: chatMessage.isBroadcast,
        restricted: chatMessage.restricted,
        isLocked: chatMessage.isLocked,
        replyCount: chatMessage.replyCount,
        replyMemberIds: chatMessage.replyMemberIds,
        latestReplyAt: chatMessage.latestReplyAt,
      })
      .from(chatMessage)
      .where(
        and(
          eq(chatMessage.conversationId, conversationId),
          inArray(
            chatMessage.externalId,
            group.map((row) => row.message.id)
          )
        )
      );
    for (const row of found) {
      stored.set(messageKey(conversationId, row.externalId), row);
    }
  }
  return stored;
};

const openContent = async (
  context: ApplyContext,
  stored: ReadonlyMap<string, StoredMessage>
) => {
  const opened = await context.run(
    context.sealed.open(ChatMessages, [...stored.values()])
  );
  return new Map(
    opened.map((row) => [messageKey(row.conversationId, row.externalId), row])
  );
};

const pinKnown = (row: Located) => row.message.pinned !== undefined;

const personIds = async (context: ApplyContext, rows: readonly Located[]) => {
  const ids = [
    ...new Set(
      rows.flatMap((row) =>
        row.message.author._tag === "App" && row.message.author.memberId
          ? [row.message.author.memberId]
          : []
      )
    ),
  ];
  if (ids.length === 0) {
    return new Set<string>();
  }
  const found = await context.tx
    .select({ externalId: chatMember.externalId })
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, context.workspaceId),
        eq(chatMember.kind, "person"),
        inArray(chatMember.externalId, ids)
      )
    );
  return new Set(found.map((row) => row.externalId));
};

const mergeOf = (
  stored: StoredMessage | undefined,
  opened: Awaited<ReturnType<typeof openContent>>,
  row: Located
) => {
  const content = opened.get(messageKey(row.conversationId, row.message.id));
  return mergeMessage(
    stored,
    row.message,
    () =>
      stored !== undefined &&
      content !== undefined &&
      (row.message.pinned === undefined ||
        row.message.pinned === stored.isPinned) &&
      sameContent(content, contentOf(row.message))
  );
};

const sameMembers = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length &&
  left.every((memberId, index) => memberId === right[index]);

const threadSettled = (stored: StoredMessage, row: Located) => {
  const thread = threadColumns(row);
  return (
    stored.isLocked === thread.isLocked &&
    thread.replyCount <= stored.replyCount &&
    (thread.replyCount < stored.replyCount ||
      sameMembers(stored.replyMemberIds, thread.replyMemberIds)) &&
    (thread.latestReplyAt === null ||
      (stored.latestReplyAt !== null &&
        thread.latestReplyAt <= stored.latestReplyAt))
  );
};

const settled = (stored: StoredMessage | undefined, row: Located) => {
  if (stored === undefined || stored.deletedAt !== null) {
    return false;
  }
  const author = authorColumns(row.message);
  return (
    stored.sentAt.getTime() === row.message.sentAt.getTime() &&
    stored.authorExternalId === author.authorExternalId &&
    stored.appExternalId === author.appExternalId &&
    stored.kind === row.message.kind &&
    stored.threadRootId === (row.message.thread?.rootId ?? null) &&
    stored.isBroadcast === (row.message.thread?.broadcast ?? false) &&
    stored.restricted === row.message.restricted &&
    threadSettled(stored, row)
  );
};

const writeMessages = async (
  context: ApplyContext,
  rows: readonly Located[]
) => {
  const batches = [
    { rows: rows.filter(pinKnown), pin: { isPinned: sql`excluded.is_pinned` } },
    { rows: rows.filter((row) => !pinKnown(row)), pin: {} },
  ];
  for (const batch of batches) {
    await writeBatch(context, batch.rows, batch.pin);
  }
};

const writeBatch = async (
  context: ApplyContext,
  rows: readonly Located[],
  pin: { readonly isPinned?: SQL }
) => {
  for (const chunk of Arr.chunksOf(rows, CHUNK)) {
    const sealed = await context.run(
      context.sealed.seal(
        ChatMessages,
        chunk.map((row) => fullRow(context, row))
      )
    );
    await context.tx
      .insert(chatMessage)
      .values(sealed)
      .onConflictDoUpdate({
        target: [chatMessage.conversationId, chatMessage.externalId],
        set: {
          ...pin,
          sentAt: sql`excluded.sent_at`,
          authorExternalId: sql`excluded.author_external_id`,
          appExternalId: sql`excluded.app_external_id`,
          appProfile: sql`excluded.app_profile`,
          kind: sql`excluded.kind`,
          system: sql`excluded.system`,
          systemKind: sql`excluded.system_kind`,
          content: sql`excluded.content`,
          attachments: sql`excluded.attachments`,
          searchTerms: sql`excluded.search_terms`,
          threadRootId: sql`excluded.thread_root_id`,
          isBroadcast: sql`excluded.is_broadcast`,
          restricted: sql`excluded.restricted`,
          editedAt: sql`excluded.edited_at`,
          syncedAt: sql`excluded.synced_at`,
          ...forwardThread,
        },
      });
  }
};

const forwardThreadUpdate = (row: Located) => {
  const thread = threadColumns(row);
  return {
    isLocked: thread.isLocked,
    replyCount: sql`greatest(${chatMessage.replyCount}, ${thread.replyCount})`,
    replyMemberIds: sql`case when ${thread.replyCount} >= ${chatMessage.replyCount} then ${sql.param(thread.replyMemberIds)}::text[] else ${chatMessage.replyMemberIds} end`,
    latestReplyAt: sql`greatest(${chatMessage.latestReplyAt}, ${thread.latestReplyAt}::timestamptz)`,
  };
};

const updateMetadata = async (context: ApplyContext, row: Located) => {
  const [sealed] = await context.run(
    context.sealed.seal(ChatMessages, [
      { ...keyColumns(context, row), appProfile: appProfileOf(row.message) },
    ])
  );
  if (sealed === undefined) {
    return;
  }
  await context.tx
    .update(chatMessage)
    .set({
      ...metadataColumns(context, row),
      appProfile: sealed.appProfile,
      ...forwardThreadUpdate(row),
    })
    .where(
      and(
        eq(chatMessage.conversationId, row.conversationId),
        eq(chatMessage.externalId, row.message.id)
      )
    );
};

const updateThread = (context: ApplyContext, row: Located) =>
  context.tx
    .update(chatMessage)
    .set({ ...forwardThreadUpdate(row), syncedAt: context.now })
    .where(
      and(
        eq(chatMessage.conversationId, row.conversationId),
        eq(chatMessage.externalId, row.message.id)
      )
    );

const bumpLatest = async (context: ApplyContext, rows: readonly Located[]) => {
  const latest = new Map<string, Date>();
  for (const row of rows.filter((candidate) =>
    showsInChannel(candidate.message)
  )) {
    const current = latest.get(row.conversationId);
    if (current === undefined || row.message.sentAt > current) {
      latest.set(row.conversationId, row.message.sentAt);
    }
  }
  for (const [conversationId, sentAt] of latest) {
    await context.tx
      .update(chatConversation)
      .set({ latestMessageAt: sentAt })
      .where(
        and(
          eq(chatConversation.id, conversationId),
          or(
            isNull(chatConversation.latestMessageAt),
            lt(chatConversation.latestMessageAt, sentAt)
          )
        )
      );
  }
};

const newestPerKey = (rows: readonly Located[]) => {
  const newest = new Map<string, Located>();
  for (const row of rows) {
    const key = messageKey(row.conversationId, row.message.id);
    const current = newest.get(key);
    if (
      current === undefined ||
      mergeMessage({ ...current.message, deletedAt: null }, row.message) ===
        "write"
    ) {
      newest.set(key, row);
    }
  }
  return [...newest.values()];
};

type IncomingChange = ChatChangeOf<"MessageUpserted" | "MessageGlimpsed">;

const locateNewest = async (
  context: ApplyContext,
  changes: readonly IncomingChange[]
) => {
  const newest = newestPerKey(
    changes.flatMap((change) => {
      const conversationId = context.conversations.get(change.conversationId);
      return conversationId === undefined
        ? []
        : [{ conversationId, message: change.message }];
    })
  );
  const people = await personIds(context, newest);
  return newest.map((row) => ({
    ...row,
    message: onBehalfOfPerson(row.message, people),
  }));
};

const emitWritten = (context: ApplyContext, rows: readonly Located[]) => {
  for (const row of rows) {
    context.emit({
      _tag: "message.upserted",
      conversationId: row.conversationId,
      messageId: row.message.id,
    });
    const rootId = rootOf(row.message);
    if (rootId !== null) {
      context.emit({
        _tag: "thread.changed",
        conversationId: row.conversationId,
        rootId,
      });
    }
  }
};

const insertMissing = async (
  context: ApplyContext,
  rows: readonly Located[]
) => {
  const inserted: Located[] = [];
  for (const chunk of Arr.chunksOf(rows, CHUNK)) {
    const sealed = await context.run(
      context.sealed.seal(
        ChatMessages,
        chunk.map((row) => fullRow(context, row))
      )
    );
    const written = await context.tx
      .insert(chatMessage)
      .values(sealed)
      .onConflictDoNothing({
        target: [chatMessage.conversationId, chatMessage.externalId],
      })
      .returning({
        conversationId: chatMessage.conversationId,
        externalId: chatMessage.externalId,
      });
    const keys = new Set(
      written.map((row) => messageKey(row.conversationId, row.externalId))
    );
    inserted.push(
      ...chunk.filter((row) =>
        keys.has(messageKey(row.conversationId, row.message.id))
      )
    );
  }
  return inserted;
};

const markFresh = (context: ApplyContext, rows: readonly Located[]) => {
  for (const row of rows) {
    context.freshMessages.add(messageKey(row.conversationId, row.message.id));
  }
};

export const glimpseMessages = async (
  context: ApplyContext,
  changes: readonly ChatChangeOf<"MessageGlimpsed">[]
) => {
  const located = await locateNewest(context, changes);
  const stored = await loadStored(context, located);
  const inserted = await insertMissing(
    context,
    located.filter(
      (row) => !stored.has(messageKey(row.conversationId, row.message.id))
    )
  );
  markFresh(context, inserted);
  await insertDerived(context, inserted);
  await countReplies(
    context,
    inserted.filter((row) => rootOf(row.message) !== null)
  );
  await adoptEarlyReplies(context, inserted);
  await bumpLatest(context, inserted);
  emitWritten(context, inserted);
};

export const upsertMessages = async (
  context: ApplyContext,
  changes: readonly ChatChangeOf<"MessageUpserted">[]
) => {
  const located = await locateNewest(context, changes);
  const stored = await loadStored(context, located);
  const opened = await openContent(context, stored);
  const byMerge: Record<MessageMerge, Located[]> = {
    write: [],
    metadata: [],
    thread: [],
  };
  for (const row of located) {
    const current = stored.get(messageKey(row.conversationId, row.message.id));
    const merge = mergeOf(current, opened, row);
    if (merge === "write" || !settled(current, row)) {
      byMerge[merge].push(row);
    }
  }
  await writeMessages(context, byMerge.write);
  const [rewrites, firstWrites] = Arr.partition(
    byMerge.write,
    (row) => !stored.has(messageKey(row.conversationId, row.message.id))
  );
  markFresh(context, firstWrites);
  await clearDerived(context, rewrites);
  await insertDerived(context, byMerge.write);
  await countReplies(
    context,
    firstWrites.filter((row) => rootOf(row.message) !== null)
  );
  await adoptEarlyReplies(context, firstWrites);
  for (const row of byMerge.metadata) {
    await updateMetadata(context, row);
  }
  for (const row of byMerge.thread) {
    await updateThread(context, row);
  }
  await bumpLatest(context, [...byMerge.write, ...byMerge.metadata]);
  emitWritten(context, [
    ...byMerge.write,
    ...byMerge.metadata,
    ...byMerge.thread,
  ]);
};
