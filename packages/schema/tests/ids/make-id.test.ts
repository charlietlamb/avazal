import { expect, test } from "bun:test";
import { Effect, Random, Schema } from "effect";
import { makeBrandedId, makeId } from "../../src/ids/make-id";

const seeded = <A>(effect: Effect.Effect<A>) =>
  Effect.runSync(effect.pipe(Effect.withRandom(Random.make("seed"))));

const AccountId = Schema.TemplateLiteral("macc_", Schema.String).pipe(
  Schema.brand("AccountId")
);

test("a seeded Random yields a fixed prefixed Crockford id", () => {
  expect(seeded(makeId("macc"))).toBe("macc_hgy2tsw0qndmpxphx7yv");
});

test("a branded id is the same seeded id decoded through its brand", () => {
  expect(seeded(makeBrandedId(AccountId, "macc"))).toBe(
    AccountId.make("macc_hgy2tsw0qndmpxphx7yv")
  );
});
