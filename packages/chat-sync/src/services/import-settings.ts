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
import { ChatJobs } from "./chat-jobs";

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

export interface ChatImportSettingsShape {
  readonly setChannel: (
    workspaceId: ChatWorkspaceId,
    conversationId: ConversationId,
    enabled: boolean
  ) => Effect.Effect<boolean>;
  readonly setMode: (
    workspaceId: ChatWorkspaceId,
    mode: ImportMode
  ) => Effect.Effect<boolean>;
  readonly settings: (
    workspaceId: ChatWorkspaceId,
    accountId: ChatAccountId
  ) => Effect.Effect<Option.Option<ImportSettings>>;
}

export class ChatImportSettings extends Context.Tag(
  "@avazal/chat-sync/ChatImportSettings"
)<ChatImportSettings, ChatImportSettingsShape>() {}

export const ChatImportSettingsLive = Layer.effect(
  ChatImportSettings,
  Effect.gen(function* () {
    const db = yield* Database;
    const jobs = yield* ChatJobs;

    const backfill = (
      workspaceId: ChatWorkspaceId,
      conversationId?: ConversationId
    ) =>
      jobs
        .enqueue({
          _tag: "ChatBackfill",
          workspaceId,
          ...(conversationId === undefined ? {} : { conversationId }),
        })
        .pipe(Effect.ignoreLogged);

    const settings = Effect.fn("ChatImportSettings.settings")(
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
            history: historyOf(row),
            messages: row.messages,
          })),
        });
      },
      (effect, workspaceId, accountId) =>
        Effect.annotateLogs(effect, { workspaceId, accountId })
    );

    const setMode = Effect.fn("ChatImportSettings.setMode")(
      function* (workspaceId: ChatWorkspaceId, mode: ImportMode) {
        const updated = yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ importMode: mode })
            .where(eq(chatWorkspace.id, workspaceId))
            .returning({ id: chatWorkspace.id })
        );
        if (updated.length === 0) {
          return false;
        }
        if (mode === "all") {
          yield* backfill(workspaceId);
        }
        yield* Effect.logInfo("chat import mode set");
        return true;
      },
      (effect, workspaceId, mode) =>
        Effect.annotateLogs(effect, { workspaceId, mode })
    );

    const setChannel = Effect.fn("ChatImportSettings.setChannel")(
      function* (
        workspaceId: ChatWorkspaceId,
        conversationId: ConversationId,
        enabled: boolean
      ) {
        const updated = yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({ importEnabled: enabled })
            .where(
              and(
                eq(chatConversation.id, conversationId),
                eq(chatConversation.workspaceId, workspaceId)
              )
            )
            .returning({ id: chatConversation.id })
        );
        if (updated.length === 0) {
          return false;
        }
        if (enabled) {
          yield* backfill(workspaceId, conversationId);
        }
        yield* Effect.logInfo("chat channel import set");
        return true;
      },
      (effect, workspaceId, conversationId, enabled) =>
        Effect.annotateLogs(effect, { workspaceId, conversationId, enabled })
    );

    return ChatImportSettings.of({ settings, setMode, setChannel });
  })
);
