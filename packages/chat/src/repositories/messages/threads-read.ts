import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatThreadState,
} from "@avazal/db/schema";
import { THREADS_PAGE, type ThreadsPage } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { Effect, Option } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import { newRepliesAfter } from "../../domain/sidebar/thread-unread";
import { forViewer, openConversations } from "../db/read-viewer";
import type { MessageRow } from "../db/rows";
import { viewerIn } from "../db/viewer";
import {
  hydrateMessages,
  loadMembers,
  referencedMembers,
} from "../hydrate/hydrate";
import { titleGroups } from "../members/group-titles";
import { heldBy } from "../members/membership";
import { threadRepliesOf } from "./message-stream";


const THREAD_PREVIEW = 3;

export const threadsRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => {
  const conversationsOf = openConversations(sealed);

  const threads = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    limit = THREADS_PAGE
  ) =>
    forViewer("threads")(
      () => viewerIn(db, session, workspaceId),
      (viewer) =>
        Effect.gen(function* () {
          const candidates = yield* Effect.promise(() =>
            db
              .select({
                message: chatMessage,
                conversation: chatConversation,
                lastReadId: chatThreadState.lastReadMessageId,
              })
              .from(chatThreadState)
              .innerJoin(
                chatMessage,
                and(
                  eq(
                    chatMessage.conversationId,
                    chatThreadState.conversationId
                  ),
                  eq(chatMessage.externalId, chatThreadState.rootMessageId)
                )
              )
              .innerJoin(
                chatConversation,
                eq(chatConversation.id, chatThreadState.conversationId)
              )
              .innerJoin(
                chatMembership,
                and(
                  eq(
                    chatMembership.conversationId,
                    chatThreadState.conversationId
                  ),
                  heldBy(chatThreadState.accountId)
                )
              )
              .where(
                and(
                  eq(chatThreadState.accountId, viewer.accountId),
                  eq(chatThreadState.following, true),
                  gt(chatMessage.replyCount, 0),
                  isNotNull(chatMessage.latestReplyAt)
                )
              )
              .orderBy(desc(chatMessage.latestReplyAt))
              .limit(limit + 1)
          );
          const roots = candidates.slice(0, limit);
          const replies = yield* Effect.promise(() =>
            threadRepliesOf(
              db,
              roots.map((root) => root.message)
            )
          );
          const previews = roots.map((root) => {
            const all =
              replies.get(
                messageKey(root.message.conversationId, root.message.externalId)
              ) ?? [];
            return { root, all, shown: all.slice(-THREAD_PREVIEW) };
          });
          const hydrated = new Map(
            (yield* hydrateMessages(
              db,
              sealed,
              viewer.accountId,
              previews.flatMap(({ root, shown }) => [root.message, ...shown])
            )).map((message) => [
              messageKey(message.conversationId, message.id),
              message,
            ])
          );
          const hydratedOf = (row: MessageRow) =>
            hydrated.get(messageKey(row.conversationId, row.externalId));
          const memberById = new Map(
            (yield* loadMembers(
              db,
              sealed,
              workspaceId,
              [...hydrated.values()].flatMap(referencedMembers)
            )).map((found) => [found.externalId, found])
          );
          const pages = previews.flatMap(({ root, all, shown }) => {
            const hydratedRoot = hydratedOf(root.message);
            if (hydratedRoot === undefined) {
              return [];
            }
            const hydratedReplies = shown.flatMap(
              (row) => hydratedOf(row) ?? []
            );
            const referenced = new Set(
              [hydratedRoot, ...hydratedReplies].flatMap(referencedMembers)
            );
            return [
              {
                root: hydratedRoot,
                replies: hydratedReplies,
                members: [...memberById.values()].filter((found) =>
                  referenced.has(found.externalId)
                ),
                missingReplies:
                  (hydratedRoot.thread?.replyCount ?? 0) >
                  hydratedReplies.length,
                newReplies: newRepliesAfter(
                  all,
                  root.message.externalId,
                  root.lastReadId,
                  viewer.memberId
                ),
              },
            ];
          });
          const conversations = new Map(
            (yield* conversationsOf(
              roots.map((root) => root.conversation)
            )).map((conversation) => [conversation.id, conversation])
          );
          return Option.some<ThreadsPage>({
            threads: pages,
            hasMore: candidates.length > limit,
            conversations: yield* titleGroups(db, sealed, viewer.memberId, [
              ...conversations.values(),
            ]),
          });
        })
    );
  return threads;
};
