import { PgClient } from "@effect/sql-pg";
import { Config, Effect, Layer, Redacted } from "effect";
import { chainStatement } from "../src/postgres/chain";
import { allRefNeighbors } from "../src/postgres/chain-neighbors";
import { LocalPostgresLive } from "../src/postgres/local";
import { dataset } from "../src/postgres/spikes/dataset";
import { EventStoreLive, searchSecret } from "../src/postgres/store";
import { EventStore, Viewer } from "../src/store";
import { fanoutWorkload } from "./fanout";
import { makeFixtures } from "./fixtures";
import { runIndexVariants } from "./index-variants";
import { measureSql } from "./measure";
import { score } from "./score";
import { graphWorkload, readWorkload } from "./workload";
import { writeWorkload } from "./write";

const run = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  const runs = yield* Config.integer("LEDGER_BENCH_RUNS").pipe(
    Config.withDefault(50),
    Config.validate({
      message: "Expected at least ten repetitions",
      validation: (n) => n >= 10,
    })
  );
  const indices = yield* Config.boolean("LEDGER_BENCH_INDEX_VARIANTS").pipe(
    Config.withDefault(true)
  );
  const count = yield* Config.integer("LEDGER_EVENTS").pipe(
    Config.withDefault(100_000)
  );
  const secret = Redacted.value(yield* searchSecret);
  const fixture = makeFixtures(count);
  const [sample] = yield* dataset(sql, fixture.hotOrgId);
  if (sample.events !== count) {
    return yield* Effect.fail(
      `Expected ${count} fixture events, found ${sample.events}; seed an isolated database first`
    );
  }
  const reads = yield* readWorkload(sql, fixture, secret, runs);
  const graph = yield* graphWorkload(sql, fixture, secret, runs);
  const store = yield* EventStore;
  const accuracy = yield* score(fixture.chains, (orgId, ref) =>
    store.chain({ ref }).pipe(Effect.provideService(Viewer, { orgId }))
  );
  const allRefsAccuracy = yield* score(fixture.chains, (org, ref) =>
    chainStatement(sql, org, { ref }, allRefNeighbors).pipe(
      Effect.map(([row]) => row)
    )
  );
  const indexVariants = indices
    ? yield* runIndexVariants(fixture.hotOrgId, measureSql(sql, runs), {
        searchText: fixture.searchQuery,
      })
    : null;
  const writes = yield* writeWorkload(sql, fixture, secret, runs);
  const fanout = yield* fanoutWorkload(sql, fixture.hotOrgId, runs);
  return {
    sample,
    fanout,
    reads,
    graph,
    accuracy,
    allRefsAccuracy,
    indexVariants,
    writes,
  };
});

await Effect.runPromise(
  run.pipe(
    Effect.provide(EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive))),
    Effect.flatMap((result) =>
      Effect.promise(() =>
        Bun.write(Bun.stdout, `${JSON.stringify(result, null, 2)}\n`)
      )
    )
  )
);
