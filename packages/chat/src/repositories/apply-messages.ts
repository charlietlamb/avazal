import {
  chatConversation,
  chatMember,
  chatMention,
  chatMessage,
  chatMessageFile,
  chatReaction,
} from "@avazal/db/schema";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { EMPTY_RICH_TEXT, mentionTargets } from "@avazal/schema/chat-rich-text";
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { ChatChangeOf, IncomingMessage } from "../domain/changes";
import { messageKey } from "../domain/message-key";
import {
  type MessageMerge,
  mergeMessage,
  showsInChannel,
} from "../domain/message-merge";
import { onBehalfOfPerson } from "../domain/on-behalf";
import type { ApplyContext } from "./apply-context";
import { countReplies, rootOf } from "./apply-replies";
import { ChatMessages } from "./sealed-tables";

const CHUNK = 1000;

interface Located {
  readonly conversationId: ConversationId;
  readonly message: IncomingMessage;
}

const chunks = <A>(items: readonly A[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size)
  );

const groupByConversation = <A extends { readonly conversationId: string }>(
  items: readonly A[]
) => {
  const groups = new Map<string, A[]>();
  for (const item of items) {
    const group = groups.get(item.conversationId) ?? [];
    group.push(item);
    groups.set(item.conversationId, group);
  }
  return groups;
};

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
  for (const chunk of chunks(rows, CHUNK)) {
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

const replaceDerived = async (
  context: ApplyContext,
  rows: readonly Located[]
) => {
  for (const [conversationId, group] of groupByConversation(rows)) {
    const ids = group.map((row) => row.message.id);
    await context.tx
      .delete(chatMention)
      .where(
        and(
          eq(chatMention.conversationId, conversationId),
          inArray(chatMention.messageId, ids)
        )
      );
    await context.tx
      .delete(chatMessageFile)
      .where(
        and(
          eq(chatMessageFile.conversationId, conversationId),
          inArray(chatMessageFile.messageId, ids)
        )
      );
  }
  const mentions = rows.flatMap((row) =>
    mentionTargets(row.message.content).map((target) => ({
      conversationId: row.conversationId,
      messageId: row.message.id,
      target,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      sentAt: row.message.sentAt,
    }))
  );
  for (const chunk of chunks(mentions, CHUNK)) {
    await context.tx.insert(chatMention).values(chunk);
  }
  const files = rows.flatMap((row) =>
    row.message.fileIds.map((fileExternalId, position) => ({
      conversationId: row.conversationId,
      messageId: row.message.id,
      fileExternalId,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      position,
    }))
  );
  for (const chunk of chunks(files, CHUNK)) {
    await context.tx
      .insert(chatMessageFile)
      .values(chunk)
      .onConflictDoNothing();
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
      .set({
        latestMessageAt: sql`greatest(${chatConversation.latestMessageAt}, ${sentAt}::timestamptz)`,
      })
      .where(eq(chatConversation.id, conversationId));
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
  for (const chunk of chunks(rows, CHUNK)) {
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
  await replaceDerived(context, inserted);
  await countReplies(
    context,
    inserted.filter((row) => rootOf(row.message) !== null)
  );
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
    byMerge[
      mergeOf(
        stored.get(messageKey(row.conversationId, row.message.id)),
        opened,
        row
      )
    ].push(row);
  }
  await writeMessages(context, byMerge.write);
  await replaceDerived(context, byMerge.write);
  await countReplies(
    context,
    byMerge.write.filter(
      (row) =>
        rootOf(row.message) !== null &&
        !stored.has(messageKey(row.conversationId, row.message.id))
    )
  );
  for (const row of byMerge.metadata) {
    await updateMetadata(context, row);
  }
  for (const row of byMerge.thread) {
    await updateThread(context, row);
  }
  await bumpLatest(context, [...byMerge.write, ...byMerge.metadata]);
  emitWritten(context, located);
};

export const pinMessage = async (
  context: ApplyContext,
  change: ChatChangeOf<"MessagePinned">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  const updated = await context.tx
    .update(chatMessage)
    .set({ isPinned: change.pinned, syncedAt: context.now })
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, change.messageId),
        isNull(chatMessage.deletedAt)
      )
    )
    .returning({ externalId: chatMessage.externalId });
  if (updated.length > 0) {
    context.emit({
      _tag: "message.upserted",
      conversationId,
      messageId: change.messageId,
    });
  }
};

export const deleteMessage = async (
  context: ApplyContext,
  change: ChatChangeOf<"MessageDeleted">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  const [emptied] = await context.run(
    context.sealed.seal(ChatMessages, [
      {
        conversationId,
        externalId: change.messageId,
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
        sentAt: change.deletedAt,
        kind: "message",
        content: EMPTY_RICH_TEXT,
        attachments: [],
        appProfile: null,
        system: null,
        systemKind: null,
        deletedAt: change.deletedAt,
        syncedAt: context.now,
      },
    ])
  );
  if (emptied === undefined) {
    return;
  }
  await context.tx
    .insert(chatMessage)
    .values({ ...emptied, searchTerms: [] })
    .onConflictDoUpdate({
      target: [chatMessage.conversationId, chatMessage.externalId],
      set: {
        content: emptied.content,
        attachments: emptied.attachments,
        searchTerms: [],
        system: null,
        systemKind: null,
        editedAt: null,
        isPinned: false,
        deletedAt: sql`least(coalesce(${chatMessage.deletedAt}, excluded.deleted_at), excluded.deleted_at)`,
        syncedAt: context.now,
      },
    });
  for (const table of [chatMention, chatReaction, chatMessageFile]) {
    await context.tx
      .delete(table)
      .where(
        and(
          eq(table.conversationId, conversationId),
          eq(table.messageId, change.messageId)
        )
      );
  }
  context.emit({
    _tag: "message.deleted",
    conversationId,
    messageId: change.messageId,
  });
};
