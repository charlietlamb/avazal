import { Config, Effect } from "effect";
import { makeJevMeter } from "../jev/meter";
import { makeRealLinker } from "../linker/real-linker";
import { runIdentityEvaluation } from "./identity-evaluation";

export const identityEvaluationProgram = Effect.gen(function* () {
  const mode = yield* Config.literal(
    "fake",
    "jev"
  )("LEDGER_IDENTITY_MODE").pipe(Config.withDefault("fake"));
  const limits =
    mode === "jev"
      ? yield* Config.all({
          synthetic: Config.literal("yes")("LEDGER_SCENARIO_SYNTHETIC_ONLY"),
          maxCalls: Config.integer("LEDGER_IDENTITY_MAX_CALLS"),
          maxUsd: Config.number("LEDGER_IDENTITY_MAX_USD"),
        })
      : { maxCalls: 0, maxUsd: 0 };
  const meter = yield* makeJevMeter(limits);
  const linker = yield* makeRealLinker(meter);
  if (!linker) {
    return yield* Effect.fail(
      new Error("Identity evaluation requires the pinned real linker")
    );
  }
  const result = yield* runIdentityEvaluation(linker.run, mode);
  const metering = yield* meter.snapshot;
  process.stdout.write(
    `${JSON.stringify({ ...result, linker: linker.revision, metering }, null, 2)}\n`
  );
});

if (import.meta.main) {
  await Effect.runPromise(identityEvaluationProgram);
}
