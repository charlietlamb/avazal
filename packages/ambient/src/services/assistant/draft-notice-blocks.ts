import { ChatDrafts } from "@avazal/chat/repositories/messages/chat-drafts";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Array as Arr, Effect, Layer, Option } from "effect";
import { draftExistsDm, draftReadyDm } from "../../domain/assistant/draft-dm";
import { draftRefOf } from "../../domain/assistant/draft-id";
import type { DraftPlace } from "../../repositories/assistant/draft-place";
import {
  ShipmentStore,
  ShipmentStoreLive,
} from "../../repositories/assistant/shipment-store";
import type { StoredReceipt } from "../../repositories/receipt-store";
import { NoticeBlocks } from "../notices/notice-blocks";

export const offeredDraftOf =
  (drafts: typeof ChatDrafts.Service) =>
  (organizationId: string, place: DraftPlace) =>
    Effect.map(
      drafts.list({ organizationId, userId: place.userId }, place.workspaceId),
      (page) =>
        Option.flatMap(page, ({ drafts: listed }) =>
          Option.map(
            Arr.findFirst(
              listed,
              (draft) =>
                draft.source === "assistant" &&
                draft.conversationId === place.conversationId &&
                draft.threadRootId === place.threadRootId
            ),
            (draft) => plainText(draft.content)
          )
        )
    );

export const DraftNoticeBlocksLive = Layer.effect(
  NoticeBlocks,
  Effect.gen(function* () {
    const store = yield* ShipmentStore;
    const offered = offeredDraftOf(yield* ChatDrafts);

    const blocks = (receipt: StoredReceipt) =>
      Effect.gen(function* () {
        const { effect, organizationId } = receipt;
        if (
          effect._tag !== "Notify" ||
          effect.template !== "draft_ready" ||
          effect.draftId === undefined
        ) {
          return Option.none<BotMessage>();
        }
        const { draftId } = effect;
        const ref = draftRefOf(draftId);
        if (Option.isNone(ref)) {
          return Option.none<BotMessage>();
        }
        const ask: MessageRef = {
          source: "chat",
          conversationId: ref.value.conversationId,
          id: ref.value.messageId,
        };
        const facts = yield* store.dmFacts(organizationId, ask);
        if (Option.isNone(facts)) {
          return Option.none<BotMessage>();
        }
        const exists = Option.some(draftExistsDm(facts.value, draftId));
        if (effect.draftState !== "placed") {
          return exists;
        }
        const place = yield* store.draftPlace(organizationId, ask, effect.who);
        if (Option.isNone(place)) {
          return exists;
        }
        const text = yield* offered(organizationId, place.value);
        return Option.match(text, {
          onNone: () => exists,
          onSome: (offeredText) =>
            Option.some(
              draftReadyDm({
                ask,
                draftId,
                facts: facts.value,
                text: offeredText,
              })
            ),
        });
      }).pipe(Effect.withSpan("DraftNoticeBlocks.blocks"));

    return NoticeBlocks.of({ blocks });
  })
).pipe(Layer.provide(ShipmentStoreLive));
