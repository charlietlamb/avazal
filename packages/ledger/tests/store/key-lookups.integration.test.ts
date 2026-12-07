import { expect } from "bun:test";
import { DataKeyStore } from "@avazal/crypto/keys/data-keys/data-key-store";
import { KeyringLive } from "@avazal/crypto/keys/keyring";
import { MemoryKeyProviderLive } from "@avazal/crypto/keys/memory-key-provider";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher, CipherLive } from "@avazal/crypto/sealing/cipher";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { LedgerDataKeyStoreLive } from "../../src/db/data-key-store-live";
import { TestLedger } from "../support/test-ledger";

let lookups = 0;

const CountedKeys = Layer.effect(
  DataKeyStore,
  Effect.map(DataKeyStore, (store) =>
    DataKeyStore.of({
      ...store,
      byId: (id) =>
        Effect.suspend(() => {
          lookups += 1;
          return store.byId(id);
        }),
    })
  )
).pipe(Layer.provide(LedgerDataKeyStoreLive));

const SealedCipher = CipherLive.pipe(Layer.provide(KeyringLive));

const layer = SealedCipher.pipe(
  Layer.provideMerge(Layer.merge(CountedKeys, MemoryKeyProviderLive)),
  Layer.provideMerge(TestLedger)
);

const VALUES = 300;

it.layer(layer)("key lookups", (test) => {
  test.effect(
    "a cold keyring opening many values sealed with one key reads data_keys once",
    () =>
      Effect.gen(function* () {
        const cipher = yield* Cipher;
        const scope = ledgerScope("org_lookups", "src_lookups");
        const sealed = yield* Effect.forEach(
          Array.from({ length: VALUES }, (_, index) => index),
          (index) => cipher.seal(scope, "aad", Buffer.from(`value ${index}`))
        );
        lookups = 0;
        const opened = yield* Effect.flatMap(Cipher, (cold) =>
          Effect.forEach(sealed, (value) => cold.open("aad", value), {
            concurrency: "unbounded",
          })
        ).pipe(Effect.provide(Layer.fresh(SealedCipher)));
        expect(Buffer.from(opened[VALUES - 1] ?? []).toString()).toBe(
          `value ${VALUES - 1}`
        );
        expect(lookups).toBe(1);
      })
  );
});
