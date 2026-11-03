import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatSyncState,
  chatWorkspace,
} from "@avazal/db/schema";
import { ImportMode } from "@avazal/schema/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat-ids";
import type {
  ChannelHistory,
  ImportSettings,
} from "@avazal/schema/chat-import-settings";
import { and, eq, isNull, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";

const decodeMode = Schema.decodeUnknownSync(ImportMode);
const toConversationId = Schema.decodeUnknownSync(ConversationId);

const historyOf = (row: {
  readonly completedAt: Date | null;
  readonly progressAt: Date | null;
}): ChannelHistory => {
  if (row.completedAt !== null) {
    return "complete";
  }
  return row.progressAt === null ? "waiting" : "importing";
};

export class ChatImportSettingsStore extends Context.Tag(
  "@avazal/chat-sync/ChatImportSettingsStore"
)<
  ChatImportSettingsStore,
  {
    readonly settings: (
      workspaceId: ChatWorkspaceId,
      accountId: ChatAccountId
    ) => Effect.Effect<Option.Option<ImportSettings>>;
  }
>() {}

export const ChatImportSettingsStoreLive = Layer.effect(
  ChatImportSettingsStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const settings = Effect.fn("ChatImportSettingsStore.settings")(
      function* (workspaceId: ChatWorkspaceId, accountId: ChatAccountId) {
        const [workspace] = yield* Effect.promise(() =>
          db
            .select({ mode: chatWorkspace.importMode })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId))
        );
        if (workspace === undefined) {
          return Option.none<ImportSettings>();
        }
        const rows = yield* Effect.promise(() =>
          db
            .select({
              id: chatConversation.id,
              enabled: chatConversation.importEnabled,
              preview: chatMembership.preview,
              progressAt: chatSyncState.backfillProgressAt,
              completedAt: chatSyncState.backfillCompletedAt,
              messages: sql<number>`(
                select count(*)::int from ${chatMessage}
                where ${chatMessage.conversationId} = ${chatConversation.id}
              )`,
            })
            .from(chatConversation)
            .innerJoin(
              chatMembership,
              eq(chatMembership.conversationId, chatConversation.id)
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
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatMembership.accountId, accountId),
                isNull(chatMembership.leftAt)
              )
            )
        );
        return Option.some<ImportSettings>({
          mode: decodeMode(workspace.mode),
          conversations: rows.map((row) => ({
            conversationId: toConversationId(row.id),
            enabled: row.enabled,
            joined: !row.preview,
            history: historyOf(row),
            messages: row.messages,
          })),
        });
      },
      (effect, workspaceId, accountId) =>
        Effect.annotateLogs(effect, { workspaceId, accountId })
    );

    return ChatImportSettingsStore.of({ settings });
  })
);
