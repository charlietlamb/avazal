import { DateTime, Effect } from "effect";
import { isSettled, type OutboxEntry } from "../../domain/outbox/outbox";
import { OutboxSources } from "../../ports/outbox-sources";
import { OutboxRepository } from "../../repositories/outbox/outbox";

export const makeSettle = Effect.gen(function* () {
  const repository = yield* OutboxRepository;
  const sources = yield* OutboxSources;

  return (entry: OutboxEntry) =>
    Effect.gen(function* () {
      const { status } = entry;
      if (!isSettled(status) || entry.settledAt !== null) {
        return;
      }
      yield* sources.settled({
        accountId: entry.accountId,
        organizationId: entry.organizationId,
        outboxId: entry.id,
        source: entry.source,
        sourceId: entry.sourceId,
        status,
      });
      yield* repository.markSettled(entry.id, yield* DateTime.nowAsDate);
    });
});
