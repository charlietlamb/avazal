import { DatabaseLive } from "@avazal/db/client";
import { restoreDrill } from "@avazal/db/keys/restore-drill";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { Clock, Console, Effect, Layer } from "effect";
import { SealedTablesRegistry } from "../../src/keys/repositories/sealed-registry";

const DrillLive = WorkspaceCryptoLive.pipe(
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const drill = Effect.gen(function* () {
  const started = yield* Clock.currentTimeMillis;
  const report = yield* restoreDrill(SealedTablesRegistry);
  const seconds = ((yield* Clock.currentTimeMillis) - started) / 1000;
  const totals = Object.values(report.tables).reduce(
    (sum, table) => ({
      opened: sum.opened + table.opened,
      destroyed: sum.destroyed + table.destroyed,
      failed: sum.failed + table.failed,
    }),
    { opened: 0, destroyed: 0, failed: 0 }
  );
  yield* Console.table(report.tables);
  yield* Console.log(
    [
      `scopes: ${report.scopes} (${report.scopesDestroyed} destroyed)`,
      `keys unwrapped: ${report.keysUnwrapped}`,
      `values opened: ${totals.opened}`,
      `values in destroyed scopes: ${totals.destroyed}`,
      `failures: ${report.failures.length}`,
      `time: ${seconds.toFixed(1)} s`,
    ].join("\n")
  );
  for (const failure of report.failures) {
    yield* Console.error(`failed: ${failure}`);
  }
  if (report.failures.length > 0) {
    return yield* Effect.dieMessage("restore drill failed");
  }
});

BunRuntime.runMain(drill.pipe(Effect.provide(DrillLive)));
