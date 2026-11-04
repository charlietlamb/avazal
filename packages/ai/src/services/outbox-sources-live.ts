import { Billing } from "@avazal/billing/billing";
import { OutboxSources, type Settlement } from "@avazal/mail/outbox-sources";
import { ComposeDraftId, DraftId } from "@avazal/schema/mail-ai";
import { Clock, Effect, Layer, Option, Schema } from "effect";
import { ComposeStore } from "../repositories/compose-store";
import { DraftStore } from "../repositories/draft-store";
import { makeOutboxHolds } from "./outbox-holds";

const decodeDraftId = Schema.decodeUnknownOption(DraftId);
const decodeComposeId = Schema.decodeUnknownOption(ComposeDraftId);

const make = Effect.gen(function* () {
  const drafts = yield* DraftStore;
  const compose = yield* ComposeStore;
  const billing = yield* Billing;
  const heldReason = yield* makeOutboxHolds;

  const settleDraft = (settlement: Settlement, id: DraftId) =>
    Effect.gen(function* () {
      const ref = {
        accountId: settlement.accountId,
        id,
        outboxId: settlement.outboxId,
        now: new Date(yield* Clock.currentTimeMillis),
      };
      yield* settlement.status === "sent"
        ? drafts.completeSend(ref)
        : drafts.releaseOutbox(ref);
    });

  const settleCompose = (settlement: Settlement, id: ComposeDraftId) => {
    const ref = { id, outboxId: settlement.outboxId };
    return settlement.status === "sent"
      ? compose.completeSend(ref)
      : compose.releaseOutbox(ref);
  };

  const settled = Effect.fn("OutboxSources.settled")(
    function* (settlement: Settlement) {
      const target =
        settlement.source === "draft"
          ? Option.map(decodeDraftId(settlement.sourceId), (id) =>
              settleDraft(settlement, id)
            )
          : Option.map(decodeComposeId(settlement.sourceId), (id) =>
              settleCompose(settlement, id)
            );
      if (Option.isNone(target)) {
        return yield* Effect.logWarning("outbox source id not recognised");
      }
      yield* target.value;
      if (settlement.status === "sent") {
        yield* billing.track({ id: settlement.organizationId }, "emails");
      }
    },
    (effect, settlement) =>
      Effect.annotateLogs(effect, {
        organizationId: settlement.organizationId,
        accountId: settlement.accountId,
        outboxId: settlement.outboxId,
        status: settlement.status,
      })
  );

  return OutboxSources.of({ heldReason, settled });
});

export const OutboxSourcesLive = Layer.effect(OutboxSources, make);
