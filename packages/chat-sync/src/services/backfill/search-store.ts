import type { MessageCursor } from "@avazal/chat/ports/chat-provider-types";
import { Database } from "@avazal/db/client";
import { chatAccount, chatConversation, chatMessage } from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";

export interface SearchProgress {
  readonly exhausted: boolean;
}

export interface SearchStoreShape {
  readonly isAccountSeeded: (
    accountId: ChatAccountId
  ) => Effect.Effect<boolean>;
  readonly markAccountSeeded: (accountId: ChatAccountId) => Effect.Effect<void>;
  readonly oldestStored: (
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<MessageCursor>>;
  readonly progress: (
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<SearchProgress>>;
  readonly record: (
    conversationId: ConversationId,
    progress: SearchProgress
  ) => Effect.Effect<void>;
  readonly seededConversations: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<readonly ExternalId[]>;
}

export class SearchStore extends Context.Tag("@avazal/chat-sync/SearchStore")<
  SearchStore,
  SearchStoreShape
>() {}

export const SearchStoreLive = Layer.effect(
  SearchStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const now = Effect.map(
      Clock.currentTimeMillis,
      (millis) => new Date(millis)
    );

    const isAccountSeeded = (accountId: ChatAccountId) =>
      Effect.promise(() =>
        db
          .select({ id: chatAccount.id })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.id, accountId),
              isNotNull(chatAccount.searchSeededAt)
            )
          )
      ).pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.withSpan("SearchStore.isAccountSeeded")
      );

    const markAccountSeeded = (accountId: ChatAccountId) =>
      Effect.flatMap(now, (at) =>
        Effect.promise(() =>
          db
            .update(chatAccount)
            .set({ searchSeededAt: at })
            .where(eq(chatAccount.id, accountId))
        )
      ).pipe(Effect.asVoid, Effect.withSpan("SearchStore.markAccountSeeded"));

    const seededConversations = (workspaceId: ChatWorkspaceId) =>
      Effect.promise(() =>
        db
          .select({ externalId: chatConversation.externalId })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              isNotNull(chatConversation.searchProgressAt)
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.map((row) => ExternalId.make(row.externalId))
        ),
        Effect.withSpan("SearchStore.seededConversations")
      );

    const progress = (conversationId: ConversationId) =>
      Effect.promise(() =>
        db
          .select({ completedAt: chatConversation.searchCompletedAt })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.id, conversationId),
              isNotNull(chatConversation.searchProgressAt)
            )
          )
      ).pipe(
        Effect.map(([row]) =>
          Option.map(
            Option.fromNullable(row),
            (found): SearchProgress => ({
              exhausted: found.completedAt !== null,
            })
          )
        ),
        Effect.withSpan("SearchStore.progress")
      );

    const record = (conversationId: ConversationId, next: SearchProgress) =>
      Effect.flatMap(now, (at) =>
        Effect.promise(() =>
          db
            .update(chatConversation)
            .set({
              searchProgressAt: at,
              searchCompletedAt: next.exhausted ? at : null,
            })
            .where(eq(chatConversation.id, conversationId))
        )
      ).pipe(Effect.asVoid, Effect.withSpan("SearchStore.record"));

    const oldestStored = (conversationId: ConversationId) =>
      Effect.promise(() =>
        db
          .select({ at: chatMessage.sentAt, messageId: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, conversationId),
              isNull(chatMessage.deletedAt)
            )
          )
          .orderBy(asc(chatMessage.sentAt), asc(chatMessage.externalId))
          .limit(1)
      ).pipe(
        Effect.map(([row]) =>
          Option.map(
            Option.fromNullable(row),
            (found): MessageCursor => ({
              at: found.at,
              messageId: ExternalId.make(found.messageId),
            })
          )
        ),
        Effect.withSpan("SearchStore.oldestStored")
      );

    return SearchStore.of({
      isAccountSeeded,
      markAccountSeeded,
      oldestStored,
      progress,
      record,
      seededConversations,
    });
  })
);
