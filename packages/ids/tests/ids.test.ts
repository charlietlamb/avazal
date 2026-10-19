import { expect, test } from "bun:test";
import { Effect, Random } from "effect";
import { makeId } from "../src/ids";

test("a seeded Random yields a fixed prefixed Crockford id", () => {
  const id = Effect.runSync(
    makeId("macc").pipe(Effect.withRandom(Random.make("seed")))
  );

  expect(id).toBe("macc_hgy2tsw0qndmpxphx7yv");
});
