import { ChatDrafts } from "@avazal/chat/repositories/messages/chat-drafts";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import type { Shipment } from "@avazal/schema/assistant/shipment";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { MemberId } from "@avazal/schema/principal";
import { DateTime, Effect, Layer, Option } from "effect";
import {
  draftIdOf,
  shipmentKey,
  trackingKey,
} from "../../domain/assistant/draft-id";
import { messageObject } from "../../domain/links/message-object";
import { Shipments } from "../../ports/shipments";
import { TrackingReply } from "../../ports/tracking-reply";
import {
  ShipmentStore,
  ShipmentStoreLive,
} from "../../repositories/assistant/shipment-store";
import { AmbientNotices } from "../notices/notices";
import { Tracking } from "./tracking";

const shippedAt = (shipment: Shipment) =>
  shipment._tag === "PullMerged"
    ? Effect.succeed(DateTime.unsafeFromDate(shipment.mergedAt))
    : DateTime.now;

export const ShipmentsLive = Layer.effect(
  Shipments,
  Effect.gen(function* () {
    const store = yield* ShipmentStore;
    const tracking = yield* Tracking;
    const replies = yield* TrackingReply;
    const drafts = yield* ChatDrafts;
    const notices = yield* AmbientNotices;

    const tell = (
      organizationId: string,
      ask: MessageRef,
      view: TrackingView,
      owner: MemberId,
      shipment: Shipment
    ) =>
      Effect.gen(function* () {
        const place = yield* store.draftPlace(organizationId, ask, owner);
        if (Option.isNone(place)) {
          return yield* Effect.logInfo("shipped ask has no owner account");
        }
        const { accountId, conversationId, threadRootId, userId, workspaceId } =
          place.value;
        const shipmentId = shipmentKey(shipment);
        const draftId = draftIdOf({
          conversationId: ask.conversationId,
          messageId: ask.id,
          shipment: shipmentId,
        });
        const subject = messageObject(ask, threadRootId);
        yield* notices.send(
          { organizationId, userId },
          { stepKey: stepKeys.draft(trackingKey(ask), shipmentId) },
          Effect.gen(function* () {
            const reply = yield* replies.draft(view);
            const placed = yield* drafts.offer(
              { accountId, organizationId, workspaceId },
              {
                conversationId,
                threadRootId,
                content: plainRichText(reply.text),
              }
            );
            return {
              effect: {
                _tag: "Notify" as const,
                subject,
                who: owner,
                template: "draft_ready" as const,
                draftId,
                draftState: placed ? ("placed" as const) : ("exists" as const),
              },
              recipientId: userId,
              target: subject,
            };
          })
        );
      }).pipe(
        Effect.catchTags({
          DraftFailed: (error) =>
            Effect.logWarning("no reply drafted for a shipped ask", error),
          BudgetExceeded: (error) =>
            Effect.logWarning("draft notice over budget", error),
          JobQueueError: Effect.die,
        })
      );

    const shipped = (organizationId: string, shipment: Shipment) =>
      Effect.gen(function* () {
        const at = yield* shippedAt(shipment);
        const asks = yield* store.asks(organizationId, shipment);
        yield* Effect.forEach(
          asks,
          (ask) =>
            tracking.shipped(ask, at).pipe(
              Effect.flatMap((view) =>
                Option.match(Option.fromNullable(view.owner), {
                  onNone: () => Effect.logInfo("shipped ask has no owner"),
                  onSome: (owner) =>
                    tell(organizationId, ask, view, owner, shipment),
                })
              ),
              Effect.catchTag("TrackingNotFound", () =>
                Effect.logInfo("shipped ask is no longer tracked")
              )
            ),
          { discard: true }
        );
      }).pipe(
        Effect.withSpan("Shipments.shipped", {
          attributes: { shipment: shipment._tag },
        })
      );

    return Shipments.of({ shipped });
  })
).pipe(Layer.provide(ShipmentStoreLive));
