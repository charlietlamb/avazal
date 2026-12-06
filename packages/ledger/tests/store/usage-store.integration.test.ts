import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { DateTime, Effect, Layer, TestClock } from "effect";
import { UsageStore } from "../../src/store/usage/usage-store";
import { UsageStoreLive } from "../../src/store/usage/usage-store-live";
import { TestLedger } from "../support/test-ledger";
import { execute } from "../support/test-store";

const layer = UsageStoreLive.pipe(Layer.provideMerge(TestLedger));

const NOW = Date.UTC(2026, 11, 4, 15);

const seed = (
  org: string,
  day: string,
  meter: string,
  quantity: number,
  usd: number
) =>
  execute(
    sql`insert into ledger.usage (org_id, day, meter, quantity, spent_usd) values (${org}, ${day}::date, ${meter}, ${quantity}, ${usd})`
  );

it.layer(layer)("usage store", (test) => {
  test.effect(
    "sums the last 30 UTC days per meter and zero-fills the rest",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        yield* seed("org_u1", "2026-11-05", "events", 7, 0.5);
        yield* seed("org_u1", "2026-12-04", "events", 3, 0.25);
        yield* seed("org_u1", "2026-11-04", "events", 1000, 9);
        yield* seed("org_u1", "2026-12-01", "runs", 2, 1.5);
        yield* seed("org_other_u1", "2026-12-01", "events", 99, 99);

        const usage = yield* (yield* UsageStore).get("org_u1");

        expect(DateTime.formatIso(usage.since)).toBe(
          "2026-11-05T00:00:00.000Z"
        );
        expect(usage.meters).toEqual([
          { meter: "events", quantity: 10, spentUsd: 0.75 },
          { meter: "bytes", quantity: 0, spentUsd: 0 },
          { meter: "runs", quantity: 2, spentUsd: 1.5 },
          { meter: "fit", quantity: 0, spentUsd: 0 },
          { meter: "links", quantity: 0, spentUsd: 0 },
          { meter: "asks", quantity: 0, spentUsd: 0 },
        ]);
      })
  );

  test.effect("reports every meter as zero for an org with no usage", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const usage = yield* (yield* UsageStore).get("org_u2");
      expect(usage.meters.map((meter) => meter.quantity)).toEqual([
        0, 0, 0, 0, 0, 0,
      ]);
    })
  );
});
