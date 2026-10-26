import type { OutboxEntry } from "@avazal/mail/outbox-domain";
import { SendGuard, type SendGuardShape } from "@avazal/mail/send-guard";
import { DraftId } from "@avazal/schema/mail-ai";
import type { HeldReason } from "@avazal/schema/outbox";
import { Effect, Option, Schema } from "effect";
import { draftHeldReason } from "../domain/held-reason";
import { DraftStore } from "../repositories/draft-store";

const decodeDraftId = Schema.decodeUnknownOption(DraftId);

export const guardHeldReason = (guard: SendGuardShape, entry: OutboxEntry) =>
  guard
    .review(
      { organizationId: entry.organizationId, userId: entry.userId },
      {
        accountId: entry.accountId,
        email: entry.message,
        acknowledged: entry.acknowledged,
        timeZone: undefined,
      }
    )
    .pipe(
      Effect.as(Option.none<HeldReason>()),
      Effect.catchTags({
        SendRefused: () => Effect.succeedSome<HeldReason>("sendBlocked"),
        SendUnconfirmed: () =>
          Effect.succeedSome<HeldReason>("needsConfirmation"),
      })
    );

export const makeOutboxHolds = Effect.gen(function* () {
  const drafts = yield* DraftStore;
  const guard = yield* SendGuard;

  const draftHold = (entry: OutboxEntry, id: DraftId) =>
    Effect.gen(function* () {
      const owned = yield* drafts.owned(entry.userId, id);
      const context =
        owned === undefined
          ? undefined
          : yield* drafts.context({
              accountId: entry.accountId,
              threadId: owned.threadId,
            });
      return draftHeldReason(id, context);
    });

  const sourceHold = (entry: OutboxEntry) =>
    entry.source === "draft"
      ? Option.match(decodeDraftId(entry.sourceId), {
          onNone: () => Effect.succeedSome<HeldReason>("draftChanged"),
          onSome: (id) => draftHold(entry, id),
        })
      : Effect.succeedNone;

  return Effect.fn("OutboxSources.heldReason")(
    function* (entry: OutboxEntry) {
      const held = yield* sourceHold(entry);
      return Option.isSome(held) ? held : yield* guardHeldReason(guard, entry);
    },
    (effect, entry) =>
      Effect.annotateLogs(effect, {
        organizationId: entry.organizationId,
        accountId: entry.accountId,
        outboxId: entry.id,
      })
  );
});
