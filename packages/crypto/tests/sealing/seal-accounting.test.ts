import { expect, test } from "bun:test";
import { Effect } from "effect";
import { DataKeyId } from "../../src/keys/data-keys/data-key-id";
import { orgScope } from "../../src/scopes/scope";
import { makeSealAccounting } from "../../src/sealing/seal-accounting";

const KEY = DataKeyId.make("0b6f1d0e-8f0a-4b8e-9d57-3f5f3b0a6c11");

const accounting = Effect.gen(function* () {
  const reserved: number[] = [];
  const store = {
    reserveSeals: (_id: DataKeyId, seals: number) =>
      Effect.sync(() => {
        reserved.push(seals);
        return seals;
      }),
  };
  const sealing = yield* makeSealAccounting(store, () => Effect.void);
  return { reserved, sealing };
});

test("flushAll leaves the store alone while no seals are pending", async () => {
  const { reserved } = await Effect.runPromise(
    Effect.gen(function* () {
      const { reserved, sealing } = yield* accounting;
      sealing.counterOf(KEY, orgScope("org_one"));
      yield* sealing.flushAll;
      yield* sealing.flushAll;
      return { reserved };
    })
  );

  expect(reserved).toEqual([]);
});

test("flushAll reserves pending seals once and then goes quiet again", async () => {
  const { reserved } = await Effect.runPromise(
    Effect.gen(function* () {
      const { reserved, sealing } = yield* accounting;
      sealing.counterOf(KEY, orgScope("org_one")).pending = 3;
      yield* sealing.flushAll;
      yield* sealing.flushAll;
      return { reserved };
    })
  );

  expect(reserved).toEqual([3]);
});
