import {
  chatConversation,
  chatMembership,
  chatSyncState,
} from "@avazal/db/schema";
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Db } from "./tx";

export const syncProgress = async (db: Db, accountIds: readonly string[]) => {
  const progress = await db
    .select({
      accountId: chatMembership.accountId,
      conversations: sql<number>`count(*)::int`,
      backfilled: sql<number>`count(*) filter (where ${or(
        isNotNull(chatSyncState.backfillProgressAt),
        isNotNull(chatConversation.latestMessageAt)
      )})::int`,
      complete: sql<number>`count(*) filter (where ${or(
        isNotNull(chatSyncState.backfillCompletedAt),
        and(
          isNull(chatSyncState.backfillPageToken),
          or(
            isNotNull(chatSyncState.backfillProgressAt),
            isNotNull(chatConversation.latestMessageAt)
          )
        )
      )})::int`,
    })
    .from(chatMembership)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMembership.conversationId)
    )
    .leftJoin(
      chatSyncState,
      and(
        eq(chatSyncState.workspaceId, chatConversation.workspaceId),
        eq(
          chatSyncState.resource,
          sql`'conversation:' || ${chatConversation.id}`
        )
      )
    )
    .where(
      and(
        inArray(chatMembership.accountId, [...accountIds]),
        isNull(chatMembership.leftAt)
      )
    )
    .groupBy(chatMembership.accountId);
  return new Map(
    progress.map(
      (row) =>
        [
          row.accountId,
          {
            conversations: row.conversations,
            backfilled: row.backfilled,
            complete: row.complete,
          },
        ] as const
    )
  );
};
