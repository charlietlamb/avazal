import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatFile,
  chatMember,
  chatMessage,
  chatMessageFile,
  chatReaction,
  chatThreadState,
} from "@avazal/db/schema";
import { type ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  AppAuthor,
  ChatFile,
  Reaction,
} from "@avazal/schema/chat/messages/message";
import { previewText } from "@avazal/schema/chat/messages/rich-text";
import { and, asc, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Effect, Schema } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import { fileColumns, fileFromRow, type MessageRow } from "../db/rows";
import type { Db } from "../db/tx";
import { ChatFiles, ChatMessages } from "../sealing/sealed-tables";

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

export const loadReactions = async (db: Db, rows: readonly MessageRow[]) => {
  const found = await db
    .select({
      conversationId: chatReaction.conversationId,
      messageId: chatReaction.messageId,
      emoji: chatReaction.emoji,
      memberIds: sql<
        string[]
      >`array_agg(${chatReaction.memberExternalId} order by ${chatReaction.createdAt}, ${chatReaction.memberExternalId})`,
      first: sql<Date>`min(${chatReaction.createdAt})`,
      url: sql<string | null>`max(${chatReaction.url})`,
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
            return {
              emoji: row.emoji,
              count: memberIds.length,
              memberIds,
              ...(row.url === null ? {} : { url: row.url }),
            };
          }),
        ] as const
    )
  );
};

export const loadFiles = (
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
          file: fileColumns,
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

export const loadFollowing = async (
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

export const loadReplyApps = (
  db: Db,
  sealed: typeof SealedTables.Service,
  rows: readonly MessageRow[]
) =>
  Effect.gen(function* () {
    const roots = rows.filter(
      (row) => row.threadRootId === row.externalId && row.replyCount > 0
    );
    if (roots.length === 0) {
      return new Map<string, AppAuthor[]>();
    }
    const memberId = sql<
      string | null
    >`coalesce(${chatMessage.authorExternalId}, ${chatMember.externalId})`;
    const replierId = sql`coalesce(${memberId}, ${chatMessage.appExternalId})`;
    const found = yield* Effect.promise(() =>
      db
        .selectDistinctOn(
          [chatMessage.conversationId, chatMessage.threadRootId, replierId],
          {
            workspaceId: chatMessage.workspaceId,
            conversationId: chatMessage.conversationId,
            externalId: chatMessage.externalId,
            threadRootId: chatMessage.threadRootId,
            appProfile: chatMessage.appProfile,
            memberId,
          }
        )
        .from(chatMessage)
        .leftJoin(
          chatMember,
          and(
            isNull(chatMessage.authorExternalId),
            eq(chatMember.workspaceId, chatMessage.workspaceId),
            eq(chatMember.appExternalId, chatMessage.appExternalId)
          )
        )
        .where(
          and(
            keyedMessages(
              chatMessage.conversationId,
              chatMessage.threadRootId,
              roots
            ),
            ne(chatMessage.externalId, chatMessage.threadRootId),
            isNotNull(chatMessage.appExternalId),
            isNull(chatMessage.deletedAt)
          )
        )
        .orderBy(
          chatMessage.conversationId,
          chatMessage.threadRootId,
          replierId,
          desc(chatMessage.sentAt)
        )
    );
    const opened = yield* sealed.open(ChatMessages, found);
    const apps = new Map<string, AppAuthor[]>();
    for (const row of opened) {
      if (row.appProfile === null || row.threadRootId === null) {
        continue;
      }
      const key = messageKey(row.conversationId, row.threadRootId);
      const app = {
        ...row.appProfile,
        memberId: row.memberId === null ? null : ExternalId.make(row.memberId),
      };
      apps.set(key, [...(apps.get(key) ?? []), app]);
    }
    return apps;
  });

export const broadcastRootOf = (
  row: Pick<MessageRow, "externalId" | "isBroadcast" | "threadRootId">
) =>
  row.isBroadcast &&
  row.threadRootId !== null &&
  row.threadRootId !== row.externalId
    ? row.threadRootId
    : null;

export const loadRootPreviews = (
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
