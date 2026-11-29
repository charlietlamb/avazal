import type { MessageRef } from "@avazal/schema/ambient/classification";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import type { Member } from "@avazal/schema/principal";
import { Effect, Option } from "effect";
import { trackingKey } from "../../domain/assistant/draft-id";
import type {
  ReceiptStore,
  StoredReceipt,
} from "../../repositories/receipt-store";

export const noDraft = () =>
  new TrackingNotFound({ message: "There's no drafted reply with that id." });

const ownsNotice = (receipt: StoredReceipt, member: Member, draftId: string) =>
  receipt.effect._tag === "Notify" &&
  receipt.effect.template === "draft_ready" &&
  receipt.effect.who === member.memberId &&
  receipt.effect.draftId === draftId;

export const draftNoticeOf =
  (receipts: typeof ReceiptStore.Service) =>
  (member: Member, ask: MessageRef, shipment: string, draftId: string) =>
    Effect.flatMap(
      receipts.atStep(
        member.organizationId,
        stepKeys.draft(trackingKey(ask), shipment)
      ),
      (found) =>
        Option.match(
          Option.filter(found, (receipt) =>
            ownsNotice(receipt, member, draftId)
          ),
          {
            onNone: () => Effect.fail(noDraft()),
            onSome: Effect.succeed,
          }
        )
    );
