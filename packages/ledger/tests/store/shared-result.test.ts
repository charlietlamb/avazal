import { expect, test } from "bun:test";
import { Deferred, Effect } from "effect";
import { makeSharedResult } from "../../src/store/shared-result";

const counted = () => {
  let runs = 0;
  return {
    runs: () => runs,
    compute: (gate: Deferred.Deferred<void>) =>
      Effect.zipRight(
        Deferred.await(gate),
        Effect.sync(() => {
          runs += 1;
          return runs;
        })
      ),
  };
};

test("concurrent reads of one key share a single run", async () => {
  const shared = makeSharedResult<number, never>();
  const { runs, compute } = counted();
  const results = await Effect.runPromise(
    Effect.gen(function* () {
      const gate = yield* Deferred.make<void>();
      const reads = yield* Effect.fork(
        Effect.all([shared("k", compute(gate)), shared("k", compute(gate))], {
          concurrency: "unbounded",
        })
      );
      yield* Effect.sleep("20 millis");
      yield* Deferred.succeed(gate, undefined);
      return yield* reads.await.pipe(Effect.flatten);
    })
  );
  expect(results).toEqual([1, 1]);
  expect(runs()).toBe(1);
});

test("a read after the shared run finishes computes afresh", async () => {
  const shared = makeSharedResult<number, never>();
  const { runs, compute } = counted();
  const results = await Effect.runPromise(
    Effect.gen(function* () {
      const gate = yield* Deferred.make<void>();
      yield* Deferred.succeed(gate, undefined);
      const first = yield* shared("k", compute(gate));
      const second = yield* shared("k", compute(gate));
      return [first, second];
    })
  );
  expect(results).toEqual([1, 2]);
  expect(runs()).toBe(2);
});
