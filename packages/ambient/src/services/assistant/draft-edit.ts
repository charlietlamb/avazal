import { ChatDrafts } from "@avazal/chat/repositories/messages/chat-drafts";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer, type Option } from "effect";
import { draftRefOf } from "../../domain/assistant/draft-id";
import {
  OwedStore,
  OwedStoreLive,
} from "../../repositories/assistant/owed-store";
import {
  ShipmentStore,
  ShipmentStoreLive,
} from "../../repositories/assistant/shipment-store";
import { ReceiptStore } from "../../repositories/receipt-store";
import { draftNoticeOf } from "./draft-notice";
import { offeredDraftOf } from "./draft-notice-blocks";

export interface DraftEdit {
  readonly ask: MessageRef;
  readonly author: string;
  readonly channel: string;
  readonly draftId: string;
  readonly fixedBy: string;
  readonly quote: string;
  readonly reply: string;
  readonly workspace: string | undefined;
}

export class DraftEdits extends Context.Tag("@avazal/ambient/DraftEdits")<
  DraftEdits,
  {
    readonly forEdit: (
      member: Member,
      draftId: string
    ) => Effect.Effect<Option.Option<DraftEdit>>;
  }
>() {}

const PULL_KEY = /^pr:.+#(\d+)$/;

const fixedByOf = (shipment: string) => {
  const number = PULL_KEY.exec(shipment)?.[1];
  return number === undefined ? "the linked Linear issue" : `PR #${number}`;
};

export const DraftEditsLive = Layer.effect(
  DraftEdits,
  Effect.gen(function* () {
    const owed = yield* OwedStore;
    const store = yield* ShipmentStore;
    const notice = draftNoticeOf(yield* ReceiptStore);
    const offered = offeredDraftOf(yield* ChatDrafts);

    const forEdit = (member: Member, draftId: string) =>
      Effect.gen(function* () {
        const ref = yield* draftRefOf(draftId);
        const ask: MessageRef = {
          source: "chat",
          conversationId: ref.conversationId,
          id: ref.messageId,
        };
        yield* notice(member, ask, ref.shipment, draftId);
        const place = yield* Effect.flatten(
          store.draftPlace(member.organizationId, ask, member.memberId)
        );
        const reply = yield* Effect.flatten(
          offered(member.organizationId, place)
        );
        const facts = yield* Effect.flatten(
          store.dmFacts(member.organizationId, ask)
        );
        const details = yield* owed.details(member, [ask]);
        const detail = details.get(`${ask.conversationId}:${ask.id}`);
        return {
          ask,
          draftId,
          reply,
          channel: facts.channel,
          author: detail?.author.name ?? "Someone",
          workspace: detail?.author.workspace,
          quote: detail?.preview ?? "",
          fixedBy: fixedByOf(ref.shipment),
        } satisfies DraftEdit;
      }).pipe(Effect.option, Effect.withSpan("DraftEdits.forEdit"));

    return DraftEdits.of({ forEdit });
  })
).pipe(Layer.provide(Layer.merge(ShipmentStoreLive, OwedStoreLive)));
