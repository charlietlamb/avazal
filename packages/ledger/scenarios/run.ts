import {
  Config,
  ConfigProvider,
  Effect,
  Layer,
  Option,
  Redacted,
} from "effect";
import { LocalPostgresLive } from "../src/postgres/local";
import { EventStoreLive } from "../src/postgres/store";
import { scenarios } from "./corpus/scenarios";
import { runIdentityEvaluation } from "./identity/identity-evaluation";
import { makeJevMeter } from "./jev/meter";
import { runFakeLinker } from "./linker/fake-linker";
import { type Mode, modeNames } from "./linker/linker-contract";
import { makeRealLinker } from "./linker/real-linker";
import { runSuite } from "./scenario-suite";

const selectedModes = Config.string("LEDGER_SCENARIO_MODES").pipe(
  Config.withDefault("deterministic,scoring,fake"),
  Config.validate({
    message: "Expected a comma-separated list of unique scenario modes",
    validation: (value) => {
      const parts = value.split(",");
      return (
        parts.every((part) => modeNames.some((mode) => mode === part)) &&
        new Set(parts).size === parts.length
      );
    },
  }),
  Config.map((value) => value.split(",") as Mode[])
);

const postgres = EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive));
const run = Effect.gen(function* () {
  const modes = yield* selectedModes;
  const only = yield* Config.option(Config.string("LEDGER_SCENARIO_ONLY"));
  const sample = yield* Config.option(
    Config.string("LEDGER_SCENARIO_1M_SAMPLE")
  );
  const selected = scenarios.filter(
    ({ id }) => Option.isNone(only) || id === only.value
  );
  const sampleIds = Option.match(sample, {
    onNone: (): string[] => [],
    onSome: (value) => value.split(","),
  });
  const sampled = scenarios.filter(({ id }) => sampleIds.includes(id));
  if (!selected.length || sampled.length !== sampleIds.length) {
    return yield* Effect.fail(new Error("Select known, unique scenario IDs"));
  }
  if (modes.includes("jev")) {
    yield* Config.literal("yes")("LEDGER_SCENARIO_SYNTHETIC_ONLY");
  }
  const meter = yield* makeJevMeter({ maxCalls: 1000, maxUsd: 7 });
  const real = yield* makeRealLinker(meter);
  if (!real && modes.includes("jev")) {
    return yield* Effect.fail(new Error("Jev requires the pinned real linker"));
  }
  const suite = {
    modes,
    meter,
    link: real?.run ?? runFakeLinker,
    linker: real?.revision ?? "lab-fallback",
  };
  yield* runSuite(suite, selected).pipe(Effect.provide(postgres));
  if (sampled.length) {
    const additional = yield* Config.all({
      database: Config.redacted("LEDGER_SCENARIO_1M_DATABASE_URL"),
      port: Config.string("LEDGER_SCENARIO_1M_PORT"),
      results: Config.string("LEDGER_SCENARIO_1M_RESULTS"),
    });
    const overrides = ConfigProvider.fromMap(
      new Map([
        ["LEDGER_DATABASE_URL", Redacted.value(additional.database)],
        ["LEDGER_PORT", additional.port],
        ["LEDGER_SCENARIO_RESULTS", additional.results],
        ["LEDGER_EVENTS", "1000000"],
      ])
    );
    const provider = ConfigProvider.orElse(overrides, () =>
      ConfigProvider.fromEnv()
    );
    yield* meter.clearReplay;
    yield* runSuite(suite, sampled).pipe(
      Effect.provide(postgres),
      Effect.withConfigProvider(provider)
    );
  }
  const identityPath = yield* Config.option(
    Config.string("LEDGER_SCENARIO_IDENTITY_RESULTS")
  );
  if (Option.isSome(identityPath)) {
    if (!real) {
      return yield* Effect.fail(
        new Error("Identity evaluation requires the pinned real linker")
      );
    }
    const before = yield* meter.snapshot;
    const results = yield* Effect.forEach(
      modes.filter((mode) => mode === "fake" || mode === "jev"),
      (mode) => runIdentityEvaluation(real.run, mode)
    );
    const after = yield* meter.snapshot;
    yield* Effect.tryPromise(() =>
      Bun.write(
        identityPath.value,
        `${JSON.stringify({
          linker: real.revision,
          results,
          metering: {
            calls: after.calls - before.calls,
            costUsd: after.costUsd - before.costUsd,
            attempts: after.attempts.slice(before.attempts.length),
            campaignCalls: after.calls,
            campaignReservedUsd: after.reservedUsd,
          },
        })}\n`
      )
    );
  }
});

await Effect.runPromise(run);
