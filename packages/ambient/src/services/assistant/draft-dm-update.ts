import type { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Effect, Option } from "effect";
import type { DraftDmText } from "../../domain/assistant/draft-dm";
import type { DraftPlace } from "../../repositories/assistant/draft-place";
import type { ShipmentStore } from "../../repositories/assistant/shipment-store";
import type { StoredReceipt } from "../../repositories/receipt-store";

export const draftDmUpdateOf =
  (
    store: typeof ShipmentStore.Service,
    surfaces: Option.Option<typeof SlackSurfaces.Service>
  ) =>
  (
    receipt: StoredReceipt,
    place: DraftPlace,
    draft: Omit<DraftDmText, "facts">,
    render: (draft: DraftDmText) => BotMessage
  ) => {
    const { effect } = receipt;
    if (
      Option.isNone(surfaces) ||
      effect._tag !== "Notify" ||
      effect.dmChannel === undefined ||
      effect.dmTs === undefined
    ) {
      return Effect.void;
    }
    const ref = {
      workspaceId: place.workspaceId,
      channel: effect.dmChannel,
      ts: effect.dmTs,
    };
    return Effect.flatMap(
      store.dmFacts(receipt.organizationId, draft.ask),
      Option.match({
        onNone: () => Effect.logInfo("draft DM facts missing"),
        onSome: (facts) =>
          surfaces.value
            .updateBlocks(ref, render({ ...draft, facts }))
            .pipe(
              Effect.catchAll((error) =>
                Effect.logWarning("draft DM not updated", error)
              )
            ),
      })
    );
  };
