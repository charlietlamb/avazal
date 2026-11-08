import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { maintenanceRun } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer, Ref, TestClock, TestContext } from "effect";
import { runOnce } from "../../src/worker/maintenance-runs";

const Harness = TestDatabase.pipe(Layer.provideMerge(TestContext.TestContext));

const stored = (name: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(maintenanceRun).where(eq(maintenanceRun.name, name))
    )
  ).pipe(Effect.map(([row]) => row?.completedAt !== null));

it.live(Harness, 60_000)("maintenance runs", (it) => {
  it.effect("runs a job once across restarts", () =>
    Effect.gen(function* () {
      const runs = yield* Ref.make(0);
      const job = { name: "once", run: Ref.update(runs, (n) => n + 1) };
      yield* runOnce(job);
      yield* runOnce(job);
      expect({
        runs: yield* Ref.get(runs),
        done: yield* stored("once"),
      }).toEqual({ runs: 1, done: true });
    })
  );

  it.effect("retries a failed job only after its claim goes stale", () =>
    Effect.gen(function* () {
      const runs = yield* Ref.make(0);
      const failing = {
        name: "retry",
        run: Effect.zipRight(
          Ref.update(runs, (n) => n + 1),
          Effect.die("boom")
        ),
      };
      yield* runOnce(failing);
      yield* runOnce(failing);
      const early = yield* Ref.get(runs);
      yield* TestClock.adjust("2 hours");
      yield* runOnce({ ...failing, run: Ref.update(runs, (n) => n + 1) });
      expect({
        early,
        runs: yield* Ref.get(runs),
        done: yield* stored("retry"),
      }).toEqual({ early: 1, runs: 2, done: true });
    })
  );
});
