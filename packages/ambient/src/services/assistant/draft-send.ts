import type { Rejected } from "@avazal/chat/domain/errors";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { ChatDrafts } from "@avazal/chat/repositories/messages/chat-drafts";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import type { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import {
  TrackingNotFound,
  type TrackingView,
} from "@avazal/schema/assistant/tracking";
import {
  plainRichText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Clock, Context, Effect, Layer, Option } from "effect";
import {
  type DraftDmText,
  draftFailedDm,
  draftSentDm,
} from "../../domain/assistant/draft-dm";
import { draftRefOf, trackingKey } from "../../domain/assistant/draft-id";
import {
  type DraftPlace,
  ShipmentStore,
  ShipmentStoreLive,
} from "../../repositories/assistant/shipment-store";
import {
  ReceiptStore,
  type StoredReceipt,
} from "../../repositories/receipt-store";
import { Tracking } from "./tracking";

export interface DraftSendInput {
  readonly body?: string | undefined;
  readonly draftId: string;
}

export interface DraftSendShape {
  readonly send: (
    member: Member,
    input: DraftSendInput
  ) => Effect.Effect<TrackingView, TrackingNotFound | Rejected | WriteNotFound>;
}

export class DraftSend extends Context.Tag("@avazal/ambient/DraftSend")<
  DraftSend,
  DraftSendShape
>() {}

const notFound = (message: string) => new TrackingNotFound({ message });

const ANY_SOURCE = ["assistant", "avazal", "slack"] as const;
const ASSISTANT_ONLY = ["assistant"] as const;

const ownsNotice = (receipt: StoredReceipt, member: Member, draftId: string) =>
  receipt.effect._tag === "Notify" &&
  receipt.effect.template === "draft_ready" &&
  receipt.effect.who === member.memberId &&
  receipt.effect.draftId === draftId;

export const DraftSendLive = Layer.effect(
  DraftSend,
  Effect.gen(function* () {
    const receipts = yield* ReceiptStore;
    const store = yield* ShipmentStore;
    const drafts = yield* ChatDrafts;
    const writes = yield* ChatWrites;
    const tracking = yield* Tracking;
    const surfaces = yield* Effect.serviceOption(SlackSurfaces);

    const updateDm = (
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

    const notice = (member: Member, ask: MessageRef, draftId: string) =>
      Effect.flatMap(
        Option.match(draftRefOf(draftId), {
          onNone: () => Effect.succeed(Option.none<StoredReceipt>()),
          onSome: (ref) =>
            receipts.atStep(
              member.organizationId,
              stepKeys.draft(trackingKey(ask), ref.shipment)
            ),
        }),
        (found) =>
          Option.match(
            Option.filter(found, (receipt) =>
              ownsNotice(receipt, member, draftId)
            ),
            {
              onNone: () =>
                Effect.fail(notFound("There's no drafted reply with that id.")),
              onSome: Effect.succeed,
            }
          )
      );

    const send = (member: Member, input: DraftSendInput) =>
      Effect.gen(function* () {
        const ref = yield* Option.match(draftRefOf(input.draftId), {
          onNone: () =>
            Effect.fail(notFound("There's no drafted reply with that id.")),
          onSome: Effect.succeed,
        });
        const ask: MessageRef = {
          source: "chat",
          conversationId: ref.conversationId,
          id: ref.messageId,
        };
        const receipt = yield* notice(member, ask, input.draftId);
        const place = yield* Effect.flatMap(
          store.draftPlace(member.organizationId, ask, member.memberId),
          Option.match({
            onNone: () =>
              Effect.fail(notFound("You're no longer in that conversation.")),
            onSome: Effect.succeed,
          })
        );
        const owner = {
          accountId: place.accountId,
          organizationId: member.organizationId,
          workspaceId: place.workspaceId,
        };
        const key = {
          conversationId: place.conversationId,
          threadRootId: place.threadRootId,
        };
        const taken = yield* drafts.take(
          owner,
          key,
          input.body === undefined ? ASSISTANT_ONLY : ANY_SOURCE
        );
        if (Option.isNone(taken)) {
          return yield* notFound("That reply was already sent.");
        }
        const content =
          input.body === undefined ? taken.value : plainRichText(input.body);
        const shown = { ask, draftId: input.draftId, text: plainText(content) };
        yield* writes
          .send(
            { organizationId: member.organizationId, userId: member.userId },
            place.conversationId,
            {
              content,
              threadRootId: place.threadRootId,
              broadcast: false,
              fileIds: [],
            }
          )
          .pipe(
            Effect.tapError((error) =>
              Effect.zipRight(
                drafts.offer(owner, { ...key, content }),
                updateDm(receipt, place, shown, (draft) =>
                  draftFailedDm(
                    draft,
                    error._tag === "Rejected"
                      ? error.reason
                      : "That conversation is gone."
                  )
                )
              )
            )
          );
        const view = yield* tracking.told(ask, input.draftId);
        const sentAt = new Date(yield* Clock.currentTimeMillis);
        yield* updateDm(receipt, place, shown, (draft) =>
          draftSentDm(draft, sentAt)
        );
        return view;
      }).pipe(Effect.withSpan("DraftSend.send"));

    return DraftSend.of({ send });
  })
).pipe(Layer.provide(ShipmentStoreLive));
