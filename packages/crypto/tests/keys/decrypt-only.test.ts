import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { Cause, Context, Effect, Exit, Layer, Option } from "effect";
import { DataKeyId } from "../../src/keys/data-keys/data-key-id";
import { DataKeyStore } from "../../src/keys/data-keys/data-key-store";
import { MemoryDataKeyStoreLive } from "../../src/keys/data-keys/memory-data-key-store";
import { DecryptOnly, decryptOnlyKeyring } from "../../src/keys/decrypt-only";
import { KeyProvider } from "../../src/keys/key-provider";
import { Keyring } from "../../src/keys/keyring";
import { MemoryKeyProviderLive } from "../../src/keys/memory-key-provider";
import { orgScope } from "../../src/scopes/scope";

const SCOPE = orgScope("org_export");

interface Services {
  readonly keyring: Context.Tag.Service<Keyring>;
  readonly provider: Context.Tag.Service<KeyProvider>;
  readonly store: Context.Tag.Service<DataKeyStore>;
}

const setup = () => {
  const calls = { generate: 0, insert: 0, unwrap: 0 };
  const CountingProvider = Layer.effect(
    KeyProvider,
    Effect.map(KeyProvider, (provider) =>
      KeyProvider.of({
        generate: (scope) => {
          calls.generate += 1;
          return provider.generate(scope);
        },
        unwrap: (...args) => {
          calls.unwrap += 1;
          return provider.unwrap(...args);
        },
      })
    )
  ).pipe(Layer.provide(MemoryKeyProviderLive));
  const CountingStore = Layer.effect(
    DataKeyStore,
    Effect.map(DataKeyStore, (store) =>
      DataKeyStore.of({
        ...store,
        insertCurrent: (key) => {
          calls.insert += 1;
          return store.insertCurrent(key);
        },
      })
    )
  ).pipe(Layer.provide(MemoryDataKeyStoreLive));
  const run = <A, E>(use: (services: Services) => Effect.Effect<A, E>) =>
    Effect.runPromiseExit(
      Effect.gen(function* () {
        const base = yield* Layer.build(
          Layer.merge(CountingProvider, CountingStore)
        );
        const provider = Context.get(base, KeyProvider);
        const store = Context.get(base, DataKeyStore);
        const keys = yield* Layer.build(
          decryptOnlyKeyring(
            Layer.succeed(KeyProvider, provider),
            Layer.succeed(DataKeyStore, store)
          )
        );
        return yield* use({
          keyring: Context.get(keys, Keyring),
          provider,
          store,
        });
      }).pipe(Effect.scoped)
    );
  return { calls, run };
};

const refusedOperation = <A, E>(exit: Exit.Exit<A, E>) => {
  if (Exit.isSuccess(exit)) {
    return "succeeded";
  }
  const defect = Option.getOrUndefined(Cause.dieOption(exit.cause));
  return defect instanceof DecryptOnly ? defect.operation : "other failure";
};

describe("decrypt-only keyring", () => {
  test("a scope with no key row stops before generating or inserting", async () => {
    const { calls, run } = setup();
    const exit = await run(({ keyring }) => keyring.forScope(SCOPE));
    expect(refusedOperation(exit)).toBe("generate");
    expect(calls).toEqual({ generate: 0, insert: 0, unwrap: 0 });
  });

  test("an existing key opens, and rotation and destroy are unreachable", async () => {
    const { calls, run } = setup();
    const exit = await run(({ keyring, provider, store }) =>
      Effect.gen(function* () {
        const generated = yield* provider.generate(SCOPE);
        yield* store.insertCurrent({
          id: DataKeyId.make(randomUUID()),
          scope: SCOPE,
          kmsKeyId: generated.masterKeyId,
          wrappedKey: generated.wrapped,
          sealsReserved: 0,
          createdAt: new Date(0),
        });
        const opened = yield* keyring.forScope(SCOPE);
        const refused = yield* Effect.forEach(
          [
            keyring.rotate(SCOPE),
            keyring.destroy(SCOPE),
            keyring.destroyKey(opened.current.id),
          ],
          (attempt) => Effect.exit(attempt).pipe(Effect.map(refusedOperation))
        );
        const rows = yield* store.scopeKeys(SCOPE);
        return { refused, rows };
      })
    );
    expect(Exit.isSuccess(exit) ? exit.value.refused : exit).toEqual([
      "generate",
      "destroyScope",
      "destroyKey",
    ]);
    const rows = Exit.isSuccess(exit) ? exit.value.rows : [];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.destroyedAt).toBeNull();
    expect(calls).toEqual({ generate: 1, insert: 1, unwrap: 1 });
  });
});
