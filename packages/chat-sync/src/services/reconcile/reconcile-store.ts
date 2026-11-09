import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import {
  type ChatAccountId,
  type ConversationId,
  type ExternalId,
  toAccountId,
} from "@avazal/schema/chat/ids";
import {
  and,
  between,
  eq,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

export interface ReconcileStoreShape {
  readonly storedReplyCounts: (
    conversationId: ConversationId,
    rootIds: readonly ExternalId[]
  ) => Effect.Effect<ReadonlyMap<string, number>>;
  readonly storedTopLevel: (
    conversationId: ConversationId,
    from: Date,
    to: Date
  ) => Effect.Effect<readonly string[]>;
  readonly unreadAccounts: (
    conversationId: ConversationId
  ) => Effect.Effect<readonly ChatAccountId[]>;
}

export class ReconcileStore extends Context.Tag(
  "@avazal/chat-sync/ReconcileStore"
)<ReconcileStore, ReconcileStoreShape>() {}

export const ReconcileStoreLive = Layer.effect(
  ReconcileStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const traced = tracedQuery("ReconcileStore");

    const storedTopLevel = (
      conversationId: ConversationId,
      from: Date,
      to: Date
    ) =>
      traced("storedTopLevel")(() =>
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, conversationId),
              between(chatMessage.sentAt, from, to),
              isNull(chatMessage.deletedAt),
              or(
                isNull(chatMessage.threadRootId),
                eq(chatMessage.threadRootId, chatMessage.externalId),
                sql`${chatMessage.isBroadcast}`
              )
            )
          )
      ).pipe(Effect.map((rows) => rows.map((row) => row.id)));

    const unreadAccounts = (conversationId: ConversationId) =>
      traced("unreadAccounts")(() =>
        db
          .select({ accountId: chatMembership.accountId })
          .from(chatMembership)
          .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .where(
            and(
              eq(chatMembership.conversationId, conversationId),
              isNull(chatMembership.leftAt),
              eq(chatAccount.status, "active"),
              or(
                isNull(chatMembership.lastReadAt),
                lt(chatMembership.lastReadAt, chatConversation.latestMessageAt)
              )
            )
          )
      ).pipe(
        Effect.map((rows) => rows.map((row) => toAccountId(row.accountId)))
      );

    const storedReplyCounts = (
      conversationId: ConversationId,
      rootIds: readonly ExternalId[]
    ) =>
      rootIds.length === 0
        ? Effect.succeed(new Map<string, number>())
        : traced("storedReplyCounts")(() =>
            db
              .select({
                rootId: chatMessage.threadRootId,
                count: sql<number>`count(*)::int`,
              })
              .from(chatMessage)
              .where(
                and(
                  eq(chatMessage.conversationId, conversationId),
                  inArray(chatMessage.threadRootId, [...rootIds]),
                  ne(chatMessage.externalId, chatMessage.threadRootId),
                  isNull(chatMessage.deletedAt)
                )
              )
              .groupBy(chatMessage.threadRootId)
          ).pipe(
            Effect.map(
              (rows) =>
                new Map(
                  rows.flatMap((row) =>
                    row.rootId === null
                      ? []
                      : [[row.rootId, row.count] as const]
                  )
                )
            )
          );

    return ReconcileStore.of({
      storedTopLevel,
      unreadAccounts,
      storedReplyCounts,
    });
  })
);
