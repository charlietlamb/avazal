import type { MessageCursor } from "@avazal/chat/chat-provider";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatSyncState,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { and, asc, eq, isNotNull, isNull, like, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";
import type { SyncWorkspace } from "./sync-store";

const accountResource = (accountId: ChatAccountId) =>
  `search:account:${accountId}`;
const conversationResource = (conversationId: ConversationId) =>
  `search:conversation:${conversationId}`;

export interface SearchProgress {
  readonly exhausted: boolean;
}

export interface SearchStoreShape {
  readonly isAccountSeeded: (
    workspaceId: ChatWorkspaceId,
    accountId: ChatAccountId
  ) => Effect.Effect<boolean>;
  readonly markAccountSeeded: (
    workspace: SyncWorkspace,
    accountId: ChatAccountId
  ) => Effect.Effect<void>;
  readonly oldestStored: (
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<MessageCursor>>;
  readonly progress: (
    workspaceId: ChatWorkspaceId,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<SearchProgress>>;
  readonly record: (
    workspace: SyncWorkspace,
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

    const upsert = (
      workspace: SyncWorkspace,
      resource: string,
      columns: {
        readonly backfillCompletedAt: Date | null;
        readonly backfillProgressAt: Date;
      }
    ) =>
      Effect.flatMap(now, (at) =>
        Effect.promise(() =>
          db
            .insert(chatSyncState)
            .values({
              workspaceId: workspace.id,
              organizationId: workspace.organizationId,
              resource,
              ...columns,
              updatedAt: at,
            })
            .onConflictDoUpdate({
              target: [chatSyncState.workspaceId, chatSyncState.resource],
              set: { ...columns, updatedAt: at },
            })
        )
      ).pipe(Effect.asVoid);

    const isAccountSeeded = (
      workspaceId: ChatWorkspaceId,
      accountId: ChatAccountId
    ) =>
      Effect.promise(() =>
        db
          .select({ resource: chatSyncState.resource })
          .from(chatSyncState)
          .where(
            and(
              eq(chatSyncState.workspaceId, workspaceId),
              eq(chatSyncState.resource, accountResource(accountId)),
              isNotNull(chatSyncState.backfillCompletedAt)
            )
          )
      ).pipe(Effect.map((rows) => rows.length > 0));

    const markAccountSeeded = (
      workspace: SyncWorkspace,
      accountId: ChatAccountId
    ) =>
      Effect.flatMap(now, (at) =>
        upsert(workspace, accountResource(accountId), {
          backfillProgressAt: at,
          backfillCompletedAt: at,
        })
      );

    const seededConversations = (workspaceId: ChatWorkspaceId) =>
      Effect.promise(() =>
        db
          .select({ externalId: chatConversation.externalId })
          .from(chatSyncState)
          .innerJoin(
            chatConversation,
            eq(
              chatSyncState.resource,
              sql`'search:conversation:' || ${chatConversation.id}`
            )
          )
          .where(
            and(
              eq(chatSyncState.workspaceId, workspaceId),
              like(chatSyncState.resource, "search:conversation:%")
            )
          )
      ).pipe(
        Effect.map((rows) => rows.map((row) => ExternalId.make(row.externalId)))
      );

    const progress = (
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId
    ) =>
      Effect.promise(() =>
        db
          .select({ completedAt: chatSyncState.backfillCompletedAt })
          .from(chatSyncState)
          .where(
            and(
              eq(chatSyncState.workspaceId, workspaceId),
              eq(chatSyncState.resource, conversationResource(conversationId))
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
        )
      );

    const record = (
      workspace: SyncWorkspace,
      conversationId: ConversationId,
      next: SearchProgress
    ) =>
      Effect.flatMap(now, (at) =>
        upsert(workspace, conversationResource(conversationId), {
          backfillProgressAt: at,
          backfillCompletedAt: next.exhausted ? at : null,
        })
      );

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
        )
      );

    return SearchStore.of({
      isAccountSeeded: (workspaceId, accountId) =>
        isAccountSeeded(workspaceId, accountId).pipe(
          Effect.withSpan("SearchStore.isAccountSeeded")
        ),
      markAccountSeeded: (workspace, accountId) =>
        markAccountSeeded(workspace, accountId).pipe(
          Effect.withSpan("SearchStore.markAccountSeeded")
        ),
      oldestStored: (conversationId) =>
        oldestStored(conversationId).pipe(
          Effect.withSpan("SearchStore.oldestStored")
        ),
      progress: (workspaceId, conversationId) =>
        progress(workspaceId, conversationId).pipe(
          Effect.withSpan("SearchStore.progress")
        ),
      record: (workspace, conversationId, next) =>
        record(workspace, conversationId, next).pipe(
          Effect.withSpan("SearchStore.record")
        ),
      seededConversations: (workspaceId) =>
        seededConversations(workspaceId).pipe(
          Effect.withSpan("SearchStore.seededConversations")
        ),
    });
  })
);
