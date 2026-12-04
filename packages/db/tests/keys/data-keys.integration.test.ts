import { expect } from "bun:test";
import {
  FLUSH_SEALS_AT,
  Keyring,
  KeyringLive,
} from "@avazal/crypto/keys/keyring";
import { MemoryKeyProviderLive } from "@avazal/crypto/keys/memory-key-provider";
import { orgScope } from "@avazal/crypto/scopes/scope";
import { openBytes, sealBytes } from "@avazal/crypto/scopes/scope-keys";
import { Database } from "@avazal/db/client";
import { DataKeyStoreLive } from "@avazal/db/keys/data-key-store-live";
import { dataKey } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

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
        const sealed = sealBytes(first, "t:c:1", encoder.encode("kept"));
        const rotated = yield* keyring.rotate(scope);
        const reopened = decoder.decode(openBytes(rotated, "t:c:1", sealed));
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

  it.effect("seal counts from two processes add up in Postgres", () =>
    Effect.gen(function* () {
      const scope = orgScope("org_budget");
      const keys = yield* Effect.flatMap(Keyring, (keyring) =>
        keyring.forScope(scope)
      );
      keys.seals.pending = FLUSH_SEALS_AT;
      yield* Effect.flatMap(Keyring, (keyring) => keyring.forScope(scope));
      yield* otherProcess(
        Effect.gen(function* () {
          const other = yield* (yield* Keyring).forScope(scope);
          other.seals.pending = 7;
        })
      );
      const [row] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db.select().from(dataKey).where(eq(dataKey.scope, scope))
        )
      );
      expect(row?.sealsReserved).toBe(FLUSH_SEALS_AT + 7);
    })
  );
});
