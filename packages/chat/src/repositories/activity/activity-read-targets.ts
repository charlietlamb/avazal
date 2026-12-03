import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { and, desc, eq, gt, isNull, ne, type SQL } from "drizzle-orm";
import { Effect } from "effect";
import type { Db, Tx } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { joinedMembership } from "../members/membership";
import { showsInChannelSql } from "../messages/message-visibility";
import { slackSidebarOf } from "../sidebar/sidebar-slack";
import { unreadThreads } from "../sidebar/sidebar-threads";
import { unreadOf } from "../sidebar/sidebar-unread";

const latestMessage = (db: Db | Tx, where: SQL | undefined) =>
  db
    .select({ messageId: chatMessage.externalId, at: chatMessage.sentAt })
    .from(chatMessage)
    .where(and(where, isNull(chatMessage.deletedAt)))
    .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId))
    .limit(1)
    .as("latest_message");

const unreadConversationTargets = (db: Db | Tx, viewer: Viewer) => {
  const latest = latestMessage(
    db,
    and(eq(chatMessage.conversationId, chatConversation.id), showsInChannelSql)
  );
  return db
    .select({
      conversationId: chatConversation.externalId,
      messageId: latest.messageId,
      at: latest.at,
    })
    .from(chatMembership)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMembership.conversationId)
    )
    .crossJoinLateral(latest)
    .where(
      and(
        eq(chatMembership.accountId, viewer.accountId),
        eq(chatConversation.workspaceId, viewer.workspace.id),
        joinedMembership,
        eq(chatConversation.isArchived, false),
        viewer.workspace.importMode === "selected"
          ? eq(chatConversation.importEnabled, true)
          : undefined,
        gt(unreadOf(viewer), 0)
      )
    );
};

const unreadThreadTargets = (
  db: Db | Tx,
  viewer: Viewer,
  followAll: readonly ExternalId[]
) => {
  const unread = unreadThreads(db, viewer, followAll);
  const latest = latestMessage(
    db,
    and(
      eq(chatMessage.conversationId, unread.conversationId),
      eq(chatMessage.threadRootId, unread.rootId),
      ne(chatMessage.externalId, unread.rootId)
    )
  );
  return db
    .select({
      conversationId: chatConversation.externalId,
      rootId: unread.rootId,
      messageId: latest.messageId,
      at: latest.at,
    })
    .from(unread)
    .innerJoin(chatConversation, eq(chatConversation.id, unread.conversationId))
    .crossJoinLateral(latest)
    .where(eq(chatConversation.workspaceId, viewer.workspace.id));
};

export const activityReadTargets = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (viewer: Viewer) =>
    Effect.gen(function* () {
      const { followAll } = yield* slackSidebarOf(db, sealed, viewer.accountId);
      return yield* Effect.promise(() =>
        db.transaction(
          async (tx) => ({
            conversations: await unreadConversationTargets(tx, viewer),
            threads: await unreadThreadTargets(tx, viewer, followAll),
          }),
          { isolationLevel: "repeatable read", accessMode: "read only" }
        )
      );
    }).pipe(Effect.withSpan("ChatReads.activityReadTargets"));
});
