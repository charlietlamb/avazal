import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import {
  chatConversation,
  chatFile,
  chatMember,
  chatMessage,
  chatMessageFile,
  chatReaction,
  chatThreadState,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type {
  Attachment,
  ChatFile,
  ChatMessage,
  Reaction,
} from "@avazal/schema/chat-message";
import { mentionTargets, previewText } from "@avazal/schema/chat-rich-text";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Schema } from "effect";
import {
  fileFromRow,
  type MessageRow,
  memberFromRow,
  messageFieldsFromRow,
  type OpenedMessage,
} from "./rows";
import { ChatFiles, ChatMembers, ChatMessages } from "./sealed-tables";
import type { Db } from "./tx";

const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toExternalIds = Schema.decodeSync(Schema.Array(ExternalId));

const keyOf = (conversationId: string, messageId: string) =>
  `${conversationId}\u0000${messageId}`;

const keyed = (
  conversationColumn: AnyPgColumn,
  messageColumn: AnyPgColumn,
  rows: readonly {
    readonly conversationId: string;
    readonly externalId: string;
  }[]
) =>
  sql`(${conversationColumn}, ${messageColumn}) in (${sql.join(
    rows.map((row) => sql`(${row.conversationId}, ${row.externalId})`),
    sql`, `
  )})`;

const loadReactions = async (db: Db, rows: readonly MessageRow[]) => {
  const reactions = new Map<string, Reaction[]>();
  const found = await db
    .select({
      conversationId: chatReaction.conversationId,
      messageId: chatReaction.messageId,
      emoji: chatReaction.emoji,
      memberIds: sql<
        string[]
      >`array_agg(${chatReaction.memberExternalId} order by ${chatReaction.createdAt}, ${chatReaction.memberExternalId})`,
      first: sql<Date>`min(${chatReaction.createdAt})`,
    })
    .from(chatReaction)
    .where(keyed(chatReaction.conversationId, chatReaction.messageId, rows))
    .groupBy(
      chatReaction.conversationId,
      chatReaction.messageId,
      chatReaction.emoji
    )
    .orderBy(sql`min(${chatReaction.createdAt})`, chatReaction.emoji);
  for (const row of found) {
    const key = keyOf(row.conversationId, row.messageId);
    const list = reactions.get(key) ?? [];
    const memberIds = toExternalIds(row.memberIds);
    list.push({ emoji: row.emoji, count: memberIds.length, memberIds });
    reactions.set(key, list);
  }
  return reactions;
};

const loadFiles = async (
  db: Db,
  sealed: SealedTablesAsync,
  rows: readonly MessageRow[]
) => {
  const files = new Map<string, ChatFile[]>();
  const found = await db
    .select({
      conversationId: chatMessageFile.conversationId,
      messageId: chatMessageFile.messageId,
      file: chatFile,
    })
    .from(chatMessageFile)
    .innerJoin(
      chatFile,
      and(
        eq(chatFile.workspaceId, chatMessageFile.workspaceId),
        eq(chatFile.externalId, chatMessageFile.fileExternalId)
      )
    )
    .where(
      keyed(chatMessageFile.conversationId, chatMessageFile.messageId, rows)
    )
    .orderBy(asc(chatMessageFile.position));
  const opened = await sealed.open(
    ChatFiles,
    found.map((row) => ({
      ...row.file,
      messageKey: keyOf(row.conversationId, row.messageId),
    }))
  );
  for (const row of opened) {
    files.set(row.messageKey, [
      ...(files.get(row.messageKey) ?? []),
      fileFromRow(row),
    ]);
  }
  return files;
};

const loadFollowing = async (
  db: Db,
  accountId: ChatAccountId,
  rows: readonly MessageRow[]
) => {
  const roots = rows.flatMap((row) =>
    row.threadRootId === null
      ? []
      : [{ conversationId: row.conversationId, externalId: row.threadRootId }]
  );
  if (roots.length === 0) {
    return new Set<string>();
  }
  const found = await db
    .select({
      conversationId: chatThreadState.conversationId,
      rootMessageId: chatThreadState.rootMessageId,
    })
    .from(chatThreadState)
    .where(
      and(
        eq(chatThreadState.accountId, accountId),
        eq(chatThreadState.following, true),
        keyed(
          chatThreadState.conversationId,
          chatThreadState.rootMessageId,
          roots
        )
      )
    );
  return new Set(
    found.map((row) => keyOf(row.conversationId, row.rootMessageId))
  );
};

const broadcastRootOf = (
  row: Pick<MessageRow, "externalId" | "isBroadcast" | "threadRootId">
) =>
  row.isBroadcast &&
  row.threadRootId !== null &&
  row.threadRootId !== row.externalId
    ? row.threadRootId
    : null;

const loadRootPreviews = async (
  db: Db,
  sealed: SealedTablesAsync,
  rows: readonly MessageRow[]
) => {
  const roots = rows.flatMap((row) => {
    const rootId = broadcastRootOf(row);
    return rootId === null
      ? []
      : [{ conversationId: row.conversationId, externalId: rootId }];
  });
  if (roots.length === 0) {
    return new Map<string, string | null>();
  }
  const found = await db
    .select({
      workspaceId: chatMessage.workspaceId,
      conversationId: chatMessage.conversationId,
      externalId: chatMessage.externalId,
      content: chatMessage.content,
    })
    .from(chatMessage)
    .where(
      and(
        keyed(chatMessage.conversationId, chatMessage.externalId, roots),
        isNull(chatMessage.deletedAt)
      )
    );
  const opened = await sealed.open(ChatMessages, found);
  return new Map(
    opened.map((row) => [
      keyOf(row.conversationId, row.externalId),
      previewText(row.content),
    ])
  );
};

const shareKeyOf = (
  workspaceId: string,
  conversationExternalId: string,
  messageId: string
) => `${workspaceId}\u0000${conversationExternalId}\u0000${messageId}`;

const loadShareReplyCounts = async (
  db: Db,
  opened: readonly OpenedMessage[]
) => {
  const shares = opened.flatMap((row) =>
    row.attachments.flatMap((attachment) =>
      attachment._tag === "MessageShare"
        ? [{ workspaceId: row.workspaceId, ...attachment }]
        : []
    )
  );
  if (shares.length === 0) {
    return new Map<string, number>();
  }
  const found = await db
    .select({
      workspaceId: chatConversation.workspaceId,
      conversationExternalId: chatConversation.externalId,
      messageId: chatMessage.externalId,
      replyCount: chatMessage.replyCount,
    })
    .from(chatMessage)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      sql`(${chatConversation.workspaceId}, ${chatConversation.externalId}, ${chatMessage.externalId}) in (${sql.join(
        shares.map(
          (share) =>
            sql`(${share.workspaceId}, ${share.conversationExternalId}, ${share.messageId})`
        ),
        sql`, `
      )})`
    );
  return new Map(
    found.map((row) => [
      shareKeyOf(row.workspaceId, row.conversationExternalId, row.messageId),
      row.replyCount,
    ])
  );
};

const withShareReplyCounts = (
  workspaceId: string,
  attachments: readonly Attachment[],
  replyCounts: ReadonlyMap<string, number>
) =>
  attachments.map((attachment) =>
    attachment._tag === "MessageShare" && attachment.preview !== null
      ? {
          ...attachment,
          preview: {
            ...attachment.preview,
            replyCount:
              replyCounts.get(
                shareKeyOf(
                  workspaceId,
                  attachment.conversationExternalId,
                  attachment.messageId
                )
              ) ?? null,
          },
        }
      : attachment
  );

const openWithShareReplyCounts = async (
  db: Db,
  sealed: SealedTablesAsync,
  rows: readonly MessageRow[]
) => {
  const opened = await sealed.open(ChatMessages, rows);
  return { opened, replyCounts: await loadShareReplyCounts(db, opened) };
};

export const hydrateMessages = async (
  db: Db,
  sealed: SealedTablesAsync,
  accountId: ChatAccountId,
  rows: readonly MessageRow[]
): Promise<readonly ChatMessage[]> => {
  if (rows.length === 0) {
    return [];
  }
  const [{ opened, replyCounts }, reactions, files, following, rootPreviews] =
    await Promise.all([
      openWithShareReplyCounts(db, sealed, rows),
      loadReactions(db, rows),
      loadFiles(db, sealed, rows),
      loadFollowing(db, accountId, rows),
      loadRootPreviews(db, sealed, rows),
    ]);
  return opened.map((row) => {
    const fields = messageFieldsFromRow(row);
    const key = keyOf(row.conversationId, row.externalId);
    const broadcastRoot = broadcastRootOf(row);
    return {
      conversationId: toConversationId(row.conversationId),
      ...fields,
      attachments: withShareReplyCounts(
        row.workspaceId,
        fields.attachments,
        replyCounts
      ),
      thread:
        fields.thread === null
          ? null
          : {
              ...fields.thread,
              following: following.has(
                keyOf(row.conversationId, fields.thread.rootId)
              ),
              rootPreview:
                broadcastRoot === null
                  ? null
                  : (rootPreviews.get(
                      keyOf(row.conversationId, broadcastRoot)
                    ) ?? null),
            },
      files: files.get(key) ?? [],
      reactions: reactions.get(key) ?? [],
      pinned: row.isPinned,
      deletedAt: row.deletedAt,
    };
  });
};

const referencedMembers = (message: ChatMessage): readonly string[] => [
  ...(message.author._tag === "Member" ? [message.author.memberId] : []),
  ...(message.author._tag === "App" && message.author.memberId !== null
    ? [message.author.memberId]
    : []),
  ...mentionTargets(message.content),
  ...message.reactions.flatMap((reaction) => reaction.memberIds),
  ...(message.thread?.replyMemberIds ?? []),
  ...(message.system !== null && "memberId" in message.system
    ? [message.system.memberId]
    : []),
];

export const loadMembers = async (
  db: Db,
  sealed: SealedTablesAsync,
  workspaceId: ChatWorkspaceId,
  memberIds: Iterable<string>
): Promise<readonly Member[]> => {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .select()
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, workspaceId),
        inArray(chatMember.externalId, ids)
      )
    );
  const opened = await sealed.open(ChatMembers, rows);
  return opened.map(memberFromRow);
};

export const membersOf = (
  db: Db,
  sealed: SealedTablesAsync,
  workspaceId: ChatWorkspaceId,
  messages: readonly ChatMessage[],
  extra: readonly string[] = []
) =>
  loadMembers(db, sealed, workspaceId, [
    ...messages.flatMap(referencedMembers),
    ...extra,
  ]);
