import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
  chatThreadState,
} from "@avazal/db/schema";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy, joinedMembership } from "../members/membership";

const candidateReply = alias(chatMessage, "candidate_reply");

export const threadCandidates = (
  db: Db,
  viewer: Viewer,
  followAll: readonly ExternalId[]
) =>
  db
    .select({
      conversationId: chatThreadState.conversationId,
      rootId: chatThreadState.rootMessageId,
    })
    .from(chatThreadState)
    .where(
      and(
        eq(chatThreadState.accountId, viewer.accountId),
        eq(chatThreadState.following, true)
      )
    )
    .union(
      db
        .select({
          conversationId: candidateReply.conversationId,
          rootId: sql<string>`${candidateReply.threadRootId}`,
        })
        .from(chatMembership)
        .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .innerJoin(
          candidateReply,
          and(
            eq(candidateReply.conversationId, chatMembership.conversationId),
            gt(candidateReply.sentAt, chatAccount.createdAt)
          )
        )
        .where(
          and(
            heldBy(viewer.accountId),
            joinedMembership,
            or(
              eq(chatConversation.kind, "dm"),
              inArray(chatConversation.externalId, [...followAll])
            ),
            ne(candidateReply.threadRootId, candidateReply.externalId),
            isNull(candidateReply.deletedAt),
            sql`${candidateReply.authorExternalId} is distinct from ${viewer.memberId}`
          )
        )
    )
    .as("thread_candidates");
