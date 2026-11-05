import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { ChatAccountId, type ConversationId } from "@avazal/schema/chat-ids";
import { and, between, eq, isNull, lt, or, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";

const toAccountId = Schema.decodeUnknownSync(ChatAccountId);

export interface ReconcileStoreShape {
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

    return ReconcileStore.of({ storedTopLevel, unreadAccounts });
  })
);
