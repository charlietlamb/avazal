import { Config, Effect, Layer } from "effect";
import { LocalPostgresLive } from "../src/postgres/local";
import { EventStoreLive } from "../src/postgres/store";
import { EventStore, Viewer } from "../src/store";
import { makeFixtures } from "./fixtures";
import type { FixtureEvent } from "./fixtures/fixture-event";
import { addPeople, setupSpike } from "./spike-data";

const batchSize = 100;
const chunkSize = 50_000;

const batches = function* (items: Iterable<FixtureEvent>) {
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

const chunks = function* <A>(items: Iterable<A>) {
  let chunk: A[] = [];
  for (const item of items) {
    chunk.push(item);
    if (chunk.length === chunkSize / batchSize) {
      yield chunk;
      chunk = [];
    }
  }
  yield chunk;
};

const seed = Effect.gen(function* () {
  const count = yield* Config.integer("LEDGER_EVENTS");
  const fixture = makeFixtures(count);
  yield* setupSpike;
  yield* addPeople(fixture.people);
  const store = yield* EventStore;
  const append = (batch: readonly FixtureEvent[]) =>
    store
      .append(
        batch[0].sourceId,
        batch.map(({ input }) => input),
        { bases: batch.map(({ refBasis }) => refBasis), summaryOnly: true }
      )
      .pipe(Effect.provideService(Viewer, { orgId: batch[0].orgId }));
  let written = 0;
  for (const rows of [fixture.events, fixture.replays]) {
    for (const chunk of chunks(batches(rows))) {
      yield* Effect.forEach(chunk, append, { concurrency: 6, discard: true });
      written += chunk.length * batchSize;
      yield* Effect.logInfo({ written });
    }
  }
});

await Effect.runPromise(
  Effect.provide(
    seed,
    EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive))
  )
);
