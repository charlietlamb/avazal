import type { SealedTables } from "@avazal/crypto/sealed-tables";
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
import { Effect, Schema } from "effect";
import { systemMembers } from "../domain/member-refs";
import { messageKey } from "../domain/message-key";
import { keyed } from "./keyed";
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

const keyedMessages = (
  conversationColumn: AnyPgColumn,
  messageColumn: AnyPgColumn,
  rows: readonly {
    readonly conversationId: string;
    readonly externalId: string;
  }[]
) =>
  keyed(
    [conversationColumn, messageColumn],
    rows.map((row) => [row.conversationId, row.externalId])
  );

const loadReactions = async (db: Db, rows: readonly MessageRow[]) => {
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
    .where(
      keyedMessages(chatReaction.conversationId, chatReaction.messageId, rows)
    )
    .groupBy(
      chatReaction.conversationId,
      chatReaction.messageId,
      chatReaction.emoji
    )
    .orderBy(sql`min(${chatReaction.createdAt})`, chatReaction.emoji);
  return new Map(
    Array.from(
      Map.groupBy(found, (row) =>
        messageKey(row.conversationId, row.messageId)
      ),
      ([key, group]) =>
        [
          key,
          group.map((row): Reaction => {
            const memberIds = toExternalIds(row.memberIds);
            return { emoji: row.emoji, count: memberIds.length, memberIds };
          }),
        ] as const
    )
  );
};

const loadFiles = (
  db: Db,
  sealed: typeof SealedTables.Service,
  rows: readonly MessageRow[]
) =>
  Effect.gen(function* () {
    const files = new Map<string, ChatFile[]>();
    const found = yield* Effect.promise(() =>
      db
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
          keyedMessages(
            chatMessageFile.conversationId,
            chatMessageFile.messageId,
            rows
          )
        )
        .orderBy(asc(chatMessageFile.position))
    );
    const opened = yield* sealed.open(
      ChatFiles,
      found.map((row) => ({
        ...row.file,
        messageKey: messageKey(row.conversationId, row.messageId),
      }))
    );
    for (const row of opened) {
      files.set(row.messageKey, [
        ...(files.get(row.messageKey) ?? []),
        fileFromRow(row),
      ]);
    }
    return files;
  });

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
        keyedMessages(
          chatThreadState.conversationId,
          chatThreadState.rootMessageId,
          roots
        )
      )
    );
  return new Set(
    found.map((row) => messageKey(row.conversationId, row.rootMessageId))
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

const loadRootPreviews = (
  db: Db,
  sealed: typeof SealedTables.Service,
  rows: readonly MessageRow[]
) =>
  Effect.gen(function* () {
    const roots = rows.flatMap((row) => {
      const rootId = broadcastRootOf(row);
      return rootId === null
        ? []
        : [{ conversationId: row.conversationId, externalId: rootId }];
    });
    if (roots.length === 0) {
      return new Map<string, string | null>();
    }
    const found = yield* Effect.promise(() =>
      db
        .select({
          workspaceId: chatMessage.workspaceId,
          conversationId: chatMessage.conversationId,
          externalId: chatMessage.externalId,
          content: chatMessage.content,
        })
        .from(chatMessage)
        .where(
          and(
            keyedMessages(
              chatMessage.conversationId,
              chatMessage.externalId,
              roots
            ),
            isNull(chatMessage.deletedAt)
          )
        )
    );
    const opened = yield* sealed.open(ChatMessages, found);
    return new Map<string, string | null>(
      opened.map((row) => [
        messageKey(row.conversationId, row.externalId),
        previewText(row.content),
      ])
    );
  });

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
      keyed(
        [
          chatConversation.workspaceId,
          chatConversation.externalId,
          chatMessage.externalId,
        ],
        shares.map((share) => [
          share.workspaceId,
          share.conversationExternalId,
          share.messageId,
        ])
      )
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

const openWithShareReplyCounts = (
  db: Db,
  sealed: typeof SealedTables.Service,
  rows: readonly MessageRow[]
) =>
  Effect.gen(function* () {
    const opened = yield* sealed.open(ChatMessages, rows);
    return {
      opened,
      replyCounts: yield* Effect.promise(() =>
        loadShareReplyCounts(db, opened)
      ),
    };
  });

export const hydrateMessages = (
  db: Db,
  sealed: typeof SealedTables.Service,
  accountId: ChatAccountId,
  rows: readonly MessageRow[]
): Effect.Effect<readonly ChatMessage[]> =>
  Effect.gen(function* () {
    if (rows.length === 0) {
      return [];
    }
    const [{ opened, replyCounts }, reactions, files, following, rootPreviews] =
      yield* Effect.all(
        [
          openWithShareReplyCounts(db, sealed, rows),
          Effect.promise(() => loadReactions(db, rows)),
          loadFiles(db, sealed, rows),
          Effect.promise(() => loadFollowing(db, accountId, rows)),
          loadRootPreviews(db, sealed, rows),
        ],
        { concurrency: "unbounded" }
      );
    return opened.map((row): ChatMessage => {
      const fields = messageFieldsFromRow(row);
      const key = messageKey(row.conversationId, row.externalId);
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
                  messageKey(row.conversationId, fields.thread.rootId)
                ),
                rootPreview:
                  broadcastRoot === null
                    ? null
                    : (rootPreviews.get(
                        messageKey(row.conversationId, broadcastRoot)
                      ) ?? null),
              },
        files: files.get(key) ?? [],
        reactions: reactions.get(key) ?? [],
        pinned: row.isPinned,
        deletedAt: row.deletedAt,
      };
    });
  });

export const referencedMembers = (message: ChatMessage): readonly string[] => [
  ...(message.author._tag === "Member" ? [message.author.memberId] : []),
  ...(message.author._tag === "App" && message.author.memberId !== null
    ? [message.author.memberId]
    : []),
  ...mentionTargets(message.content),
  ...message.reactions.flatMap((reaction) => reaction.memberIds),
  ...(message.thread?.replyMemberIds ?? []),
  ...systemMembers(message.system),
];

export const loadMembers = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId,
  memberIds: Iterable<string>
): Effect.Effect<readonly Member[]> =>
  Effect.gen(function* () {
    const ids = [...new Set(memberIds)];
    if (ids.length === 0) {
      return [];
    }
    const rows = yield* Effect.promise(() =>
      db
        .select()
        .from(chatMember)
        .where(
          and(
            eq(chatMember.workspaceId, workspaceId),
            inArray(chatMember.externalId, ids)
          )
        )
    );
    const opened = yield* sealed.open(ChatMembers, rows);
    return opened.map(memberFromRow);
  });

export const membersOf = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId,
  messages: readonly ChatMessage[],
  extra: readonly string[] = []
) =>
  loadMembers(db, sealed, workspaceId, [
    ...messages.flatMap(referencedMembers),
    ...extra,
  ]);
