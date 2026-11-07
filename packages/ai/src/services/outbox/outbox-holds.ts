import type { OutboxEntry } from "@avazal/mail/domain/outbox/outbox";
import { SendGuard, type SendGuardShape } from "@avazal/mail/ports/send-guard";
import type { DraftId } from "@avazal/schema/mail/ai";
import type { HeldReason } from "@avazal/schema/mail/sending/outbox";
import { Effect, Option } from "effect";
import { draftHeldReason } from "../../domain/outbox/held-reason";
import { draftSourceId } from "../../domain/outbox/outbox-source-id";
import { DraftStore } from "../../repositories/drafts/draft-store";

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
      ? Option.match(draftSourceId(entry.sourceId), {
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
