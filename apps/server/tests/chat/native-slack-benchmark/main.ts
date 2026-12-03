import { Database } from "@avazal/db/client";
import { Config, Effect, Logger, LogLevel } from "effect";
import { makeInboxHarness } from "../native-slack-inbox-harness";
import { makeBatch } from "./batch";
import { initSql, percentiles, summarizePhase } from "./measure";
import { makeStageTrace } from "./trace";
import { RULES, seedWorld } from "./world";

const { allowed, harness } = makeInboxHarness();

const localServices = Effect.gen(function* () {
  for (const name of ["TEST_DATABASE_URL", "LOCALSTACK_URL"]) {
    const url = new URL(yield* Config.string(name));
    if (url.hostname !== "127.0.0.1") {
      return yield* Effect.dieMessage(
        `${name} must be a private loopback endpoint`
      );
    }
  }
});

const report = (record: object) =>
  Effect.promise(() => Bun.write(Bun.stdout, `${JSON.stringify(record)}\n`));

const bench = (trace: Effect.Effect.Success<typeof makeStageTrace>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* initSql(db);
    const world = yield* seedWorld;
    allowed.add(world.organizationId);
    const batch = yield* makeBatch;
    yield* report({
      rules: RULES,
      users: RULES,
      methodology: {
        intake: "signed requests through the real in-process HTTP handler",
        admission:
          "explicit production inbox sweep after each batch (no five-second scheduling cadence)",
        delivery:
          "production run watcher drains admitted native runs; recorded model and loopback Slack; native Slack wire pacing disabled",
        queueLag:
          "persisted run creation to first executor step (includes waiting for the batch admission barrier)",
        recovery:
          "abandon a real inbox claim, check live lease, expire it in the fixture DB, and run the production sweep",
        sql: "pg_stat_statements top-level successful calls, excluding transaction control and benchmark probes",
      },
    });
    yield* batch(world, "no-match", 1);
    const scenario = (
      name: string,
      kind: Parameters<typeof batch>[1],
      size: number,
      batches = 1,
      replays = 0
    ) =>
      Effect.gen(function* () {
        yield* trace.reset;
        const results = yield* Effect.forEach(
          Array.from({ length: batches }),
          () => batch(world, kind, size, replays)
        );
        const intake = results.map((result) => result.intake);
        const replay = results.map((result) => result.replay);
        const delivery = results.flatMap((result) => result.delivery ?? []);
        const samples = delivery.flatMap(({ value }) => value);
        yield* report({
          name,
          stageMs: yield* trace.snapshot,
          batches,
          batchSize: size,
          runs: results.reduce((total, item) => total + item.runCount, 0),
          modelCalls: results.reduce(
            (total, item) => total + item.modelCalls,
            0
          ),
          intake: {
            ...summarizePhase(intake),
            ackMs: percentiles(intake.flatMap(({ value }) => value)),
          },
          admission: summarizePhase(results.map((result) => result.admission)),
          delivery: {
            ...summarizePhase(delivery),
            queueLagMs: percentiles(samples.map(({ queueMs }) => queueMs)),
            eventToTerminalMs: percentiles(samples.map(({ ageMs }) => ageMs)),
          },
          replay: {
            ...summarizePhase(replay),
            ackMs: percentiles(replay.flatMap(({ value }) => value)),
          },
        });
      });
    yield* scenario("no-match steady", "no-match", 1, 12);
    yield* scenario("no-match burst", "no-match", 16, 1, 3);
    yield* scenario("forward steady", "forward", 1, 3);
    yield* scenario("forward burst", "forward", 4, 1, 3);
    yield* scenario("expired lease recovery", "recovery", 1, 1, 3);
    yield* world.summarize;
    yield* scenario("model burst", "model", 2, 1, 3);
  });

await Effect.runPromise(
  Effect.gen(function* () {
    yield* localServices;
    const trace = yield* makeStageTrace;
    yield* bench(trace).pipe(
      Effect.scoped,
      Effect.provide(harness),
      Effect.withTracer(trace.tracer)
    );
  }).pipe(
    Logger.withMinimumLogLevel(LogLevel.Warning),
    Effect.timeout("6 minutes")
  )
);
