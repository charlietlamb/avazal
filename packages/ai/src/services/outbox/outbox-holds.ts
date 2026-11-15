import type { OutboxEntry } from "@avazal/mail/domain/outbox/outbox";
import type { DraftId } from "@avazal/schema/mail/ai";
import type { HeldReason } from "@avazal/schema/mail/sending/outbox";
import { Effect, Option } from "effect";
import { draftHeldReason } from "../../domain/outbox/held-reason";
import { draftSourceId } from "../../domain/outbox/outbox-source-id";
import { DraftStore } from "../../repositories/drafts/draft-store";

export const makeOutboxHolds = Effect.gen(function* () {
  const drafts = yield* DraftStore;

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

  return Effect.fn("OutboxSources.heldReason")(
    (entry: OutboxEntry) =>
      entry.source === "draft"
        ? Option.match(draftSourceId(entry.sourceId), {
            onNone: () => Effect.succeedSome<HeldReason>("draftChanged"),
            onSome: (id) => draftHold(entry, id),
          })
        : Effect.succeedNone,
    (effect, entry) =>
      Effect.annotateLogs(effect, {
        organizationId: entry.organizationId,
        accountId: entry.accountId,
        outboxId: entry.id,
      })
  );
});
