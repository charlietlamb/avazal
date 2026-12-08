import { parseArgs } from "node:util";
import { memoryKeyProvider } from "@avazal/crypto/keys/memory-key-provider";
import { Clock, Effect } from "effect";
import { harnessWith } from "../tests/support/harness";
import { scaleOf, scaleOptions } from "./bench-scale";
import { BENCH_MASTER, ensureOrg } from "./bench-snapshot";

const { values } = parseArgs({ options: scaleOptions });

const seed = Effect.gen(function* () {
  const began = yield* Clock.currentTimeMillis;
  yield* ensureOrg(values.snapshot, scaleOf(values));
  const seconds = ((yield* Clock.currentTimeMillis) - began) / 1000;
  console.log(`org ready in ${seconds}s at ${values.snapshot}`);
}).pipe(
  Effect.provide(harnessWith(memoryKeyProvider(BENCH_MASTER))),
  Effect.scoped
);

await Effect.runPromise(seed);
process.exit(0);
