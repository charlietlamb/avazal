import type { ImportMode } from "@avazal/schema/chat/chat";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat/ids";
import { Context, Effect, Layer, Schema } from "effect";
import { ChatJobs } from "../chat-jobs";
import { ChatImportSettingsStore } from "./import-settings-store";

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
    const store = yield* ChatImportSettingsStore;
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
        if (!(yield* store.setMode(workspaceId, mode))) {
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
        const found = yield* store.setChannel(
          workspaceId,
          conversationId,
          enabled,
          accountId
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
