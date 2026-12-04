import { describe, expect, test } from "bun:test";
import { Duration, Effect, Layer, TestClock, TestContext } from "effect";
import { MemoryDataKeyStoreLive } from "../../src/keys/data-keys/memory-data-key-store";
import { Keyring, KeyringLive } from "../../src/keys/keyring";
import { MemoryKeyProviderLive } from "../../src/keys/memory-key-provider";
import { KeyRotation, KeyRotationLive } from "../../src/rotation/key-rotation";
import { SealedDatabase } from "../../src/rotation/sealed-database";
import { type KeyScope, ledgerScope, orgScope } from "../../src/scopes/scope";
import { sealedRegistry } from "../../src/sealing/sealed-registry";

const Live = KeyRotationLive(sealedRegistry([])).pipe(
  Layer.provide(Layer.succeed(SealedDatabase, {} as SealedDatabase["Type"])),
  Layer.provideMerge(KeyringLive),
  Layer.provide(Layer.merge(MemoryDataKeyStoreLive, MemoryKeyProviderLive))
);

const rotateFully = (scope: KeyScope) =>
  Effect.gen(function* () {
    const keyring = yield* Keyring;
    const rotation = yield* KeyRotation;
    yield* keyring.forScope(scope);
    const ticket = yield* rotation.start(scope);
    yield* TestClock.adjust(Duration.hours(1));
    const step = yield* rotation.step(ticket, 100);
    const old = yield* Effect.either(keyring.keyById(ticket.keyId));
    return {
      step: step._tag === "Finished" ? step.outcome : step._tag,
      opens: old._tag === "Right",
    };
  }).pipe(
    Effect.provide(Live),
    Effect.scoped,
    Effect.provide(TestContext.TestContext),
    Effect.runPromise
  );

describe("rotation and ledger keys", () => {
  test("a retired ledger key is kept, because ledger rows are erased by tombstone first and never resealed by rotation", async () => {
    expect(await rotateFully(ledgerScope("org_1", "src_1", "C1"))).toEqual({
      step: "kept",
      opens: true,
    });
  });

  test("a retired Workspace key with no sealed rows is still destroyed", async () => {
    expect(await rotateFully(orgScope("org_1"))).toEqual({
      step: "destroyed",
      opens: false,
    });
  });
});
