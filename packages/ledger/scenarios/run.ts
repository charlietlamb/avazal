import { randomUUID } from "node:crypto";
import { Config, Effect, Layer, Option } from "effect";
import { LocalPostgresLive } from "../src/postgres/local";
import { EventStoreLive } from "../src/postgres/store";
import { scenarios } from "./corpus/scenarios";
import { makeJevMeter } from "./jev/meter";
import { projectJevCost } from "./jev/projection";
import { runFakeLinker } from "./linker/fake-linker";
import { type Mode, modeNames } from "./linker/linker-contract";
import { makeRealLinker } from "./linker/real-linker";
import { makeScenarioHttp } from "./scenario-http";
import { makeScenarioIngest } from "./scenario-ingest";
import { setupScenarioLedger } from "./scenario-ledger";
import { runScenario } from "./scenario-run";

const run = Effect.gen(function* () {
  const orgId = yield* Config.string("LEDGER_ORG_ID");
  const noiseEvents = yield* Config.integer("LEDGER_EVENTS");
  const resultsPath = yield* Config.string("LEDGER_SCENARIO_RESULTS");
  const filter = yield* Config.option(Config.string("LEDGER_SCENARIO_ONLY"));
  const modes = yield* Config.string("LEDGER_SCENARIO_MODES").pipe(
    Config.withDefault("deterministic,scoring,fake"),
    Config.validate({
      message: "Expected a comma-separated list of unique scenario modes",
      validation: (value) => {
        const parts = value.split(",");
        return parts.every((part) => modeNames.some((mode) => mode === part)) &&
          new Set(parts).size === parts.length;
      },
    }),
    Config.map((value) => value.split(",") as Mode[])
  );
  const selected = scenarios.filter(({ id }) => Option.isNone(filter) || id === filter.value);
  if (!(selected.length && (noiseEvents === 100_000 || noiseEvents === 1_000_000))) {
    return yield* Effect.fail(new Error("Select a known scenario and a seeded 100k or 1M database"));
  }
  const meter = yield* makeJevMeter({ maxCalls: 1000, maxUsd: 7 });
  const real = yield* makeRealLinker(meter);
  const revision = yield* Config.option(Config.string("LEDGER_LINKER_REVISION"));
  if ((real && Option.isNone(revision)) || (!real && modes.includes("jev"))) {
    return yield* Effect.fail(new Error("The real linker requires a pinned checkout and revision"));
  }
  yield* setupScenarioLedger;
  const http = yield* makeScenarioHttp;
  const ingest = yield* makeScenarioIngest(http);
  const { items } = yield* http.operations.search({
    payload: { to: "2026-06-30T23:59:59.999Z", limit: 100, format: "detailed" },
  });
  const context = items.filter(({ sourceId }) => /^src_[0-9a-z]{26}$/u.test(sourceId))
    .map(({ refs: _refs, ...event }) => event)
    .sort((a, b) => a.seq - b.seq);
  const run = randomUUID();
  const results = yield* Effect.forEach(selected, (scenario) =>
    runScenario<unknown>({ run, orgId, modes, context, http, ingest, link: real ?? runFakeLinker }, scenario)
      .pipe(Effect.tap(() => Effect.logInfo(`Completed ${scenario.id}`)))
  );
  const metering = yield* meter.snapshot;
  const scenarioEvents = selected.flatMap(({ steps }) => steps)
    .filter((step) => step.kind === "deliver" && step.expected === "created").length;
  const candidates = metering.calls;
  const sample = { ...metering, candidates, volume: { scenarioEvents, noiseEvents } };
  const costs = metering.calls === 0 ? null : {
    perThousandEligible: projectJevCost(sample, { noiseEvents: 0, scenarioEvents: 1000 }),
    perThousandRaw: projectJevCost(sample, { noiseEvents, scenarioEvents: 1000 * scenarioEvents / (noiseEvents + scenarioEvents) }),
    monthlyEligible: [5000, 50_000, 500_000].map((daily) =>
      projectJevCost(sample, { noiseEvents: 0, scenarioEvents: daily * 30 })),
  };
  yield* Effect.tryPromise(() => Bun.write(resultsPath, JSON.stringify({
    run, orgId, noiseEvents, scenarioEvents, candidateContext: context.length,
    linker: Option.getOrElse(revision, () => "lab-fallback"), modes, metering, costs, results,
  }) + "\n"));
});

await Effect.runPromise(run.pipe(Effect.provide(EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive)))));
