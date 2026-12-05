import { describe, expect, test } from "bun:test";
import { Effect, Layer, Redacted } from "effect";
import { probeKeyProvider, probeKeyScope } from "../../src/keys/key-probe";
import { KeyProvider } from "../../src/keys/key-provider";
import { MemoryKeyProviderLive } from "../../src/keys/memory-key-provider";
import { ledgerScope } from "../../src/scopes/scope";

const probe = (layer: Layer.Layer<KeyProvider>) =>
  Effect.runPromise(probeKeyProvider.pipe(Effect.provide(layer)));

const unwrapsToOtherBytes = Layer.effect(
  KeyProvider,
  Effect.map(KeyProvider, (real) =>
    KeyProvider.of({
      generate: real.generate,
      unwrap: () => Effect.succeed(Redacted.make(Buffer.alloc(32, 7))),
    })
  )
).pipe(Layer.provide(MemoryKeyProviderLive));

describe("probeKeyProvider", () => {
  test("passes when the wrapped key opens to the generated key", async () => {
    expect(await probe(MemoryKeyProviderLive)).toBe(true);
  });

  test("generates and opens under the scope it is given", async () => {
    const scopes: string[] = [];
    const recording = Layer.effect(
      KeyProvider,
      Effect.map(KeyProvider, (real) =>
        KeyProvider.of({
          generate: (scope) => {
            scopes.push(scope);
            return real.generate(scope);
          },
          unwrap: (scope, masterKeyId, wrapped) => {
            scopes.push(scope);
            return real.unwrap(scope, masterKeyId, wrapped);
          },
        })
      )
    ).pipe(Layer.provide(MemoryKeyProviderLive));
    const scope = ledgerScope("healthz", "probe");
    expect(
      await Effect.runPromise(
        probeKeyScope(scope).pipe(Effect.provide(recording))
      )
    ).toBe(true);
    expect(scopes).toEqual([scope, scope]);
  });

  test("fails when the wrapped key opens to different bytes", async () => {
    expect(await probe(unwrapsToOtherBytes)).toBe(false);
  });
});
