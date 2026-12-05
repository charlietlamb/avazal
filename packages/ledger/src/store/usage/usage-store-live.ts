import { DateTime, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { Meter, USAGE_DAYS } from "../../schema/usage";
import { meterTotals } from "./usage-repository";
import { UsageStore } from "./usage-store";

export const UsageStoreLive = Layer.effect(
  UsageStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;

    return UsageStore.of({
      get: (orgId) =>
        Effect.gen(function* () {
          const since = DateTime.startOf(
            DateTime.subtract(yield* DateTime.now, { days: USAGE_DAYS - 1 }),
            "day"
          );
          const totals = yield* meterTotals(
            db,
            orgId,
            DateTime.formatIsoDateUtc(since)
          );
          return {
            since,
            meters: Meter.literals.map((meter) => ({
              quantity: 0,
              spentUsd: 0,
              ...totals.find((row) => row.meter === meter),
              meter,
            })),
          };
        }).pipe(Effect.withSpan("UsageStore.get", { attributes: { orgId } })),
    });
  })
);
