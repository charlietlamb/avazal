import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import type { ImportMode } from "@avazal/schema/chat";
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

const toConversationId = Schema.decodeUnknownSync(ConversationId);
const PREVIEWABLE_KIND = "channel";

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
    readonly setChannel: (
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId,
      enabled: boolean,
      accountId: ChatAccountId
    ) => Effect.Effect<boolean>;
    readonly setMode: (
      workspaceId: ChatWorkspaceId,
      mode: ImportMode
    ) => Effect.Effect<boolean>;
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
              progressAt: chatConversation.backfillProgressAt,
              completedAt: chatConversation.backfillCompletedAt,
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
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatMembership.accountId, accountId),
                isNull(chatMembership.leftAt)
              )
            )
        );
        return Option.some<ImportSettings>({
          mode: workspace.mode,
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

    const setMode = (workspaceId: ChatWorkspaceId, mode: ImportMode) =>
      Effect.promise(() =>
        db
          .update(chatWorkspace)
          .set({ importMode: mode })
          .where(eq(chatWorkspace.id, workspaceId))
          .returning({ id: chatWorkspace.id })
      ).pipe(
        Effect.map((updated) => updated.length > 0),
        Effect.withSpan("ChatImportSettingsStore.setMode")
      );

    const setChannel = (
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId,
      enabled: boolean,
      accountId: ChatAccountId
    ) =>
      Effect.promise(() =>
        db.transaction(async (tx) => {
          const [conversation] = await tx
            .update(chatConversation)
            .set({ importEnabled: enabled })
            .where(
              and(
                eq(chatConversation.id, conversationId),
                eq(chatConversation.workspaceId, workspaceId)
              )
            )
            .returning({
              kind: chatConversation.kind,
              organizationId: chatConversation.organizationId,
            });
          if (conversation === undefined) {
            return false;
          }
          if (!enabled) {
            await tx
              .delete(chatMembership)
              .where(
                and(
                  eq(chatMembership.conversationId, conversationId),
                  eq(chatMembership.preview, true)
                )
              );
          } else if (conversation.kind === PREVIEWABLE_KIND) {
            await tx
              .insert(chatMembership)
              .values({
                accountId,
                conversationId,
                organizationId: conversation.organizationId,
                preview: true,
              })
              .onConflictDoNothing();
          }
          return true;
        })
      ).pipe(Effect.withSpan("ChatImportSettingsStore.setChannel"));

    return ChatImportSettingsStore.of({ settings, setChannel, setMode });
  })
);
