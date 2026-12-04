import { PgClient } from "@effect/sql-pg";
import { Config, Effect, Layer, Option, Redacted } from "effect";
import { chainStatement } from "../src/postgres/chain";
import { LocalPostgresLive } from "../src/postgres/local";
import { EventStoreLive, searchSecret } from "../src/postgres/store";
import { buildCounts, buildStatements } from "./data-model-build";
import { edgeNeighbors, linkWorkload } from "./data-model-links";
import { readsWorkload } from "./data-model-reads";
import { dataModelSchema } from "./data-model-schema";
import { searchWorkload } from "./data-model-search";
import { throughputWorkload } from "./data-model-throughput";
import { triggerWorkload } from "./data-model-trigger";
import { workBuildStatements } from "./data-model-work-build";
import { workStability } from "./data-model-work-stability";
import { makeFixtures } from "./fixtures";
import { timed } from "./measure";
import { score } from "./score";

const run = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  const count = yield* Config.integer("LEDGER_EVENTS");
  const runs = yield* Config.integer("LEDGER_BENCH_RUNS").pipe(
    Config.withDefault(50)
  );
  const searchRounds = yield* Config.integer("LEDGER_SEARCH_ROUNDS").pipe(
    Config.withDefault(25)
  );
  const build = yield* Config.boolean("LEDGER_DM_BUILD").pipe(
    Config.withDefault(false)
  );
  const sections = yield* Config.string("LEDGER_DM_SECTIONS").pipe(
    Config.withDefault("links,reads,trigger,search")
  );
  const searchOptions = yield* Config.string("LEDGER_SEARCH_OPTIONS").pipe(
    Config.option
  );
  const searchMedium = yield* Config.string("LEDGER_SEARCH_MEDIUM").pipe(
    Config.option
  );
  const secret = Redacted.value(yield* searchSecret);
  const fixture = makeFixtures(count);
  const wanted = new Set(sections.split(","));
  const steps = build
    ? yield* Effect.forEach(
        [
          yield* Effect.promise(dataModelSchema),
          ...buildStatements,
          ...workBuildStatements,
        ],
        (statement) =>
          timed(sql.unsafe(statement)).pipe(
            Effect.map(({ ms }) => ({
              step: statement.trim().split("\n")[0].slice(0, 80),
              ms,
            }))
          )
      )
    : [];
  const [{ built }] = yield* sql<{
    built: boolean;
  }>`SELECT to_regnamespace('ledger_dm') IS NOT NULL AS built`;
  const counts = built ? (yield* sql.unsafe(buildCounts))[0] : null;
  const section = <A, E, R>(name: string, work: Effect.Effect<A, E, R>) =>
    wanted.has(name) ? work : Effect.succeed(null);
  return {
    events: count,
    build: steps,
    counts,
    links: yield* section("links", linkWorkload(sql, fixture, secret, runs)),
    quality: yield* section(
      "links",
      score(fixture.chains, (org, ref) =>
        chainStatement(sql, org, { ref }, edgeNeighbors()).pipe(
          Effect.map(([row]) => row)
        )
      )
    ),
    reads: yield* section("reads", readsWorkload(sql, fixture, runs)),
    trigger: yield* section("trigger", triggerWorkload(sql, fixture, runs)),
    search: yield* section(
      "search",
      searchWorkload(sql, fixture, secret, searchRounds, {
        options: Option.getOrUndefined(searchOptions)?.split(","),
        medium: Option.getOrUndefined(searchMedium),
      })
    ),
    stability: yield* section("stability", workStability(sql)),
    throughput: yield* section(
      "throughput",
      throughputWorkload(sql, fixture, secret)
    ),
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
