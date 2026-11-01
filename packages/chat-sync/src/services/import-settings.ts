import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import type { ImportMode } from "@avazal/schema/chat";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat-ids";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { ChatJobs } from "./chat-jobs";

const PREVIEWABLE_KIND = "channel";

export class ChatImportTargetMissing extends Schema.TaggedError<ChatImportTargetMissing>()(
  "ChatImportTargetMissing",
  {}
) {}

export interface ChatImportSettingsShape {
  readonly setChannel: (
    workspaceId: ChatWorkspaceId,
    conversationId: ConversationId,
    enabled: boolean,
    accountId: ChatAccountId
  ) => Effect.Effect<void, ChatImportTargetMissing>;
  readonly setMode: (
    workspaceId: ChatWorkspaceId,
    mode: ImportMode
  ) => Effect.Effect<void, ChatImportTargetMissing>;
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
          return yield* new ChatImportTargetMissing();
        }
        if (mode === "all") {
          yield* backfill(workspaceId);
        }
        yield* Effect.logInfo("chat import mode set");
      },
      (effect, workspaceId, mode) =>
        Effect.annotateLogs(effect, { workspaceId, mode })
    );

    const setChannel = Effect.fn("ChatImportSettings.setChannel")(
      function* (
        workspaceId: ChatWorkspaceId,
        conversationId: ConversationId,
        enabled: boolean,
        accountId: ChatAccountId
      ) {
        const now = new Date(yield* Clock.currentTimeMillis);
        const found = yield* Effect.promise(() =>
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
                  workspaceId,
                  joinedAt: now,
                  preview: true,
                })
                .onConflictDoNothing();
            }
            return true;
          })
        );
        if (!found) {
          return yield* new ChatImportTargetMissing();
        }
        if (enabled) {
          yield* backfill(workspaceId, conversationId);
        }
        yield* Effect.logInfo("chat channel import set");
      },
      (effect, workspaceId, conversationId, enabled) =>
        Effect.annotateLogs(effect, { workspaceId, conversationId, enabled })
    );

    return ChatImportSettings.of({ setMode, setChannel });
  })
);
