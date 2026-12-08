import { parseArgs } from "node:util";
import { memoryKeyProvider } from "@avazal/crypto/keys/memory-key-provider";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { Effect, Redacted } from "effect";
import { harnessWith } from "../tests/support/harness";
import { scaleOf, scaleOptions } from "./bench-scale";
import { BENCH_MASTER, ensureOrg } from "./bench-snapshot";

const { values } = parseArgs({ options: scaleOptions });

const shell = Effect.gen(function* () {
  yield* ensureOrg(values.snapshot, scaleOf(values));
  const { url } = yield* DatabaseConfig;
  const admin = new URL(Redacted.value(url));
  admin.username = "postgres";
  admin.password = new URL(process.env.E2E_ADMIN_URL ?? "").password;
  console.log(`psql ${admin}`);
  yield* Effect.never;
}).pipe(
  Effect.provide(harnessWith(memoryKeyProvider(BENCH_MASTER))),
  Effect.scoped
);

await Effect.runPromise(shell);
