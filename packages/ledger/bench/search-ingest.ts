import { PgClient } from "@effect/sql-pg";
import { Config, Effect, Fiber, Layer, Redacted, Ref } from "effect";
import { LocalPostgresLive } from "../src/postgres/local";
import { searchStatement } from "../src/postgres/search";
import { dataset } from "../src/postgres/spikes/dataset";
import { EventStoreLive, searchSecret } from "../src/postgres/store";
import type { SearchQuery } from "../src/read";
import { EventStore, Viewer } from "../src/store";
import { makeFixtures } from "./fixtures";
import { explainStatement, summarize, timed } from "./measure";
import { searchWriters } from "./search-writers";

const readerCount = 2;
const rounds = 25;
const pause = "100 millis";

const run = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  const store = yield* EventStore;
  const count = yield* Config.integer("LEDGER_EVENTS").pipe(
    Config.withDefault(1_000_000)
  );
  const fixture = makeFixtures(count);
  const org = fixture.hotOrgId;
  const [sample] = yield* dataset(sql, org, true);
  if (sample.events !== count) {
    return yield* Effect.fail(
      `Expected exactly ${count} events, found ${sample.events}; seed a fresh isolated database first`
    );
  }
  const secret = Redacted.value(yield* searchSecret);
  const common = { query: fixture.searchQuery };
  const cases = [
    ["common", common],
    ["common-slack", { ...common, typePrefix: "slack." }],
    ["common-today", { ...common, from: fixture.todayStart, to: fixture.asOf }],
    ["broad", { query: "preview" }],
    ["selective", { query: "LDGA-41" }],
    ["no-match", { query: "unmatchedledgerterm" }],
  ] as const satisfies readonly (readonly [string, typeof SearchQuery.Type])[];
  const measure = (repetitions: number) =>
    Effect.forEach(
      Array.from({ length: readerCount }, (_, reader) => reader),
      (reader) =>
        Effect.forEach(
          Array.from(
            { length: repetitions * cases.length },
            (_, step) => cases[(step + reader * 2) % cases.length]
          ),
          ([name, query]) =>
            timed(store.search(query)).pipe(
              Effect.map(({ ms, value }) => ({
                name,
                ms,
                hits: value.items.length,
              })),
              Effect.provideService(Viewer, { orgId: org })
            )
        ),
      { concurrency: readerCount }
    );
  const plans = Effect.forEach(cases, ([name, query]) =>
    explainStatement(sql, searchStatement(sql, org, secret, query)).pipe(
      Effect.map((plan) => ({ name, plan }))
    )
  );

  const append = yield* searchWriters(fixture);
  yield* measure(2);
  const idle = yield* measure(rounds);
  const idlePlans = yield* plans;

  const batches = yield* Ref.make<readonly number[]>([]);
  const stopped = yield* Ref.make(false);
  const record = (ms: number) =>
    Ref.update(batches, (values) => [...values, ms]);
  yield* append(0, record);
  const writer = yield* Effect.forkScoped(
    Effect.gen(function* () {
      for (let pair = 1; !(yield* Ref.get(stopped)); pair++) {
        yield* append(pair, record);
        yield* Effect.sleep(pause);
      }
    })
  );
  const loaded = yield* Effect.raceFirst(
    Effect.gen(function* () {
      yield* measure(2);
      const before = (yield* Ref.get(batches)).length;
      const { ms, value: reads } = yield* timed(measure(rounds));
      const appends = (yield* Ref.get(batches)).slice(before);
      if (!appends.length) {
        return yield* Effect.fail("No batches committed during timed reads");
      }
      const loadedPlans = yield* plans;
      return { ms, reads, appends, plans: loadedPlans };
    }),
    Fiber.join(writer).pipe(
      Effect.andThen(Effect.fail("Writers ended before the benchmark"))
    )
  );
  yield* Ref.set(stopped, true);
  yield* Fiber.join(writer);

  const report = (reads: typeof idle, analyzed: typeof idlePlans) =>
    cases.map(([name, query], index) => {
      const matched = reads.flat().filter((row) => row.name === name);
      const hits = matched.map((row) => row.hits);
      return {
        ...summarize(
          name,
          matched.map(({ ms }) => ms)
        ),
        query,
        pageHits: [Math.min(...hits), Math.max(...hits)],
        plan: analyzed[index].plan,
      };
    });
  return {
    sample,
    readerCount,
    idle: report(idle, idlePlans),
    loaded: report(loaded.reads, loaded.plans),
    ingest: {
      pause,
      ...summarize("append-100", loaded.appends),
      readWindowMs: loaded.ms,
      committedEvents: loaded.appends.length * 100,
      eventsPerSecond: (loaded.appends.length * 100_000) / loaded.ms,
    },
  };
});

await Effect.runPromise(
  run.pipe(
    Effect.scoped,
    Effect.provide(EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive))),
    Effect.flatMap((result) =>
      Effect.promise(() =>
        Bun.write(Bun.stdout, `${JSON.stringify(result, null, 2)}\n`)
      )
    )
  )
);
