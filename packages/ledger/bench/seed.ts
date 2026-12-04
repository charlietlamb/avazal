import { Config, Effect, Layer } from "effect";
import { LocalPostgresLive } from "../src/postgres/local";
import { addPeople, setupSpike } from "../src/postgres/spike-data";
import { EventStoreLive } from "../src/postgres/store";
import { EventStore, Viewer } from "../src/store";
import { makeFixtures } from "./fixtures";
import type { FixtureEvent } from "./fixtures/fixture-event";

const batchSize = 100;
const grouped = function* (items: Iterable<FixtureEvent>) {
  const pending = new Map<string, FixtureEvent[]>();
  for (const item of items) {
    const key = `${item.orgId}/${item.sourceId}`;
    const batch = pending.get(key) ?? [];
    batch.push(item);
    if (batch.length === batchSize) {
      pending.delete(key);
      yield batch;
    } else {
      pending.set(key, batch);
    }
  }
  yield* pending.values();
};

const seed = Effect.gen(function* () {
  const count = yield* Config.integer("LEDGER_EVENTS").pipe(
    Config.withDefault(100_000)
  );
  const fixture = makeFixtures(count);
  yield* setupSpike;
  yield* addPeople(fixture.people);
  const store = yield* EventStore;
  const counters = { created: 0, duplicate: 0 };
  const append = (rows: Iterable<FixtureEvent>) =>
    Effect.forEach(
      grouped(rows),
      (batch) =>
        Effect.gen(function* () {
          const [first] = batch;
          const result = yield* store
            .append(
              first.sourceId,
              batch.map(({ input }) => input),
              {
                bases: batch.map(({ refBasis }) => refBasis),
                summaryOnly: true,
              }
            )
            .pipe(Effect.provideService(Viewer, { orgId: first.orgId }));
          for (const item of result.items) {
            if (item.status === "rejected") {
              return yield* Effect.fail(item.reason);
            }
            counters[item.status] += 1;
          }
        }),
      { discard: true, concurrency: 6 }
    );
  yield* append(fixture.events);
  yield* append(fixture.replays);
  yield* Effect.logInfo({ requested: count, ...counters });
});

const layer = EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive));
await Effect.runPromise(Effect.provide(seed, layer));
