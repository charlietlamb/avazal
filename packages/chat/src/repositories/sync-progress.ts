import {
  chatAccount,
  chatConversation,
  chatMembership,
} from "@avazal/db/schema";
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { importable } from "./db/importable";
import type { Db } from "./db/tx";

export const syncProgress = async (db: Db, accountIds: readonly string[]) => {
  const reached = or(
    isNotNull(chatConversation.backfillProgressAt),
    isNotNull(chatConversation.latestMessageAt)
  );
  const progress = await db
    .select({
      accountId: chatMembership.accountId,
      conversations: sql<number>`count(*)::int`,
      backfilled: sql<number>`count(*) filter (where ${reached})::int`,
      complete: sql<number>`count(*) filter (where ${or(
        isNotNull(chatConversation.backfillCompletedAt),
        and(isNull(chatConversation.backfillPageToken), reached)
      )})::int`,
    })
    .from(chatMembership)
    .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMembership.conversationId)
    )
    .where(
      and(
        inArray(chatMembership.accountId, [...accountIds]),
        isNull(chatMembership.leftAt),
        eq(chatAccount.status, "active"),
        importable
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
