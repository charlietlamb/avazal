import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { dataKey } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { DataKeyStoreLive } from "../src/data-key-store-live";
import { Keyring, KeyringLive } from "../src/keyring";
import { MemoryKeyProviderLive } from "../src/memory-key-provider";
import { orgScope } from "../src/scope";
import { sealedText } from "../src/sealed-column";

const processKeyring = KeyringLive.pipe(Layer.provide(DataKeyStoreLive));

const Live = processKeyring.pipe(
  Layer.provideMerge(MemoryKeyProviderLive),
  Layer.provideMerge(TestDatabase)
);

const otherProcess = <A, E>(effect: Effect.Effect<A, E, Keyring>) =>
  Effect.scoped(Effect.provide(effect, processKeyring));

it.live(Live)("data keys in Postgres", (it) => {
  it.effect(
    "two processes racing to create a scope end with one current key",
    () =>
      Effect.gen(function* () {
        const scope = orgScope("org_race");
        const [left, right] = yield* Effect.all(
          [
            Effect.flatMap(Keyring, (keyring) => keyring.forScope(scope)),
            otherProcess(
              Effect.flatMap(Keyring, (keyring) => keyring.forScope(scope))
            ),
          ],
          { concurrency: "unbounded" }
        );
        const rows = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db.select().from(dataKey).where(eq(dataKey.scope, scope))
          )
        );
        expect(left.current.id).toBe(right.current.id);
        expect(rows.length).toBe(1);
        expect(rows[0]?.version).toBe(1);
      })
  );

  it.effect(
    "rotation retires the old key; destroy removes every wrapped key",
    () =>
      Effect.gen(function* () {
        const scope = orgScope("org_life");
        const keyring = yield* Keyring;
        const first = yield* keyring.forScope(scope);
        const sealed = sealedText.seal(first, "t:c:1", "kept");
        const rotated = yield* keyring.rotate(scope);
        const reopened = sealedText.open(rotated, "t:c:1", sealed);
        const destroyed = yield* keyring.destroy(scope);
        const rows = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db.select().from(dataKey).where(eq(dataKey.scope, scope))
          )
        );
        expect(reopened).toBe("kept");
        expect(destroyed.length).toBe(2);
        expect(
          rows.map((row) => [
            row.version,
            row.wrappedKey,
            row.destroyedAt !== null,
          ])
        ).toEqual([
          [1, null, true],
          [2, null, true],
        ]);
      })
  );

  it.effect("seal reservations are shared across processes", () =>
    Effect.gen(function* () {
      const scope = orgScope("org_budget");
      const keys = yield* Effect.flatMap(Keyring, (keyring) =>
        keyring.forScope(scope)
      );
      keys.budget.remaining = 0;
      yield* Effect.flatMap(Keyring, (keyring) => keyring.forScope(scope));
      const other = yield* otherProcess(
        Effect.flatMap(Keyring, (keyring) => keyring.forScope(scope))
      );
      const [row] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db.select().from(dataKey).where(eq(dataKey.scope, scope))
        )
      );
      expect(other.budget.remaining).toBe(2 ** 16);
      expect(row?.sealsReserved).toBe(3 * 2 ** 16);
    })
  );
});
