import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatActivityDoneLive } from "@avazal/chat/repositories/activity/chat-activity-done";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { ChatLaterLive } from "@avazal/chat/repositories/messages/chat-later";
import { ReminderChangesLive } from "@avazal/chat/services/reminder-changes";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { SealedTablesLive } from "@avazal/crypto/sealing/sealed-tables";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { toConversationId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { refKey } from "@avazal/schema/refs/object-ref";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import { ConfigProvider, Effect, Layer } from "effect";
import { LabelStoreLive } from "../../src/repositories/label-store";
import { LinkStoreLive } from "../../src/repositories/link-store";
import { ReceiptStoreLive } from "../../src/repositories/receipt-store";
import { VerdictFactsLive } from "../../src/repositories/verdict-facts";
import { AmbientEffectsLive } from "../../src/services/ambient-effects";
import { AmbientStateLive } from "../../src/services/ambient-state";
import { OwedLive } from "../../src/services/assistant/owed";
import { BrainLinksLive } from "../../src/services/brain-links";
import { AmbientNoticesLive } from "../../src/services/notices/notices";
import { recordedQueue } from "../support/effects-harness";

const objectRefs = Layer.mock(ObjectRefs, {
  summaries: (_viewer, refs) =>
    Effect.succeed(
      new Map(
        refs.map((ref) => [
          refKey(ref),
          {
            _tag: "Conversation" as const,
            url: "",
            title: "conversation",
            id: toConversationId(ref._tag === "Avazal" ? ref.id : ""),
            kind: "channel" as const,
            workspaceId: toWorkspaceId("chws_test"),
            message: null,
            thread: null,
          },
        ])
      )
    ),
});

export const owedTestLayer = (
  pageSize: number,
  config: ReadonlyArray<readonly [string, string]> = []
) =>
  OwedLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        AmbientStateLive,
        AmbientEffectsLive.pipe(Layer.provideMerge(AmbientNoticesLive))
      )
    ),
    Layer.provideMerge(BrainLinksLive),
    Layer.provideMerge(
      Layer.mergeAll(
        LabelStoreLive,
        LinkStoreLive,
        ReceiptStoreLive,
        VerdictFactsLive,
        ChatLaterLive,
        ChatStoreLive,
        ChatAccountsLive,
        ChatActivityDoneLive,
        Layer.mock(ChatSurfaces, {}),
        recordedQueue,
        objectRefs
      )
    ),
    Layer.provideMerge(ReminderChangesLive),
    Layer.provideMerge(SealedTablesLive),
    Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
    Layer.provideMerge(TestDatabase),
    Layer.provide(
      Layer.setConfigProvider(
        ConfigProvider.fromMap(
          new Map([["OWED_PAGE_SIZE", String(pageSize)], ...config])
        ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
      )
    )
  );
