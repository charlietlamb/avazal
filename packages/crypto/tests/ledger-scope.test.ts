import { describe, expect, test } from "bun:test";
import { Effect, Layer, TestContext } from "effect";
import { keyIdFromBytes } from "../src/keys/data-keys/data-key-id";
import { MemoryDataKeyStoreLive } from "../src/keys/data-keys/memory-data-key-store";
import { Keyring, KeyringLive } from "../src/keys/keyring";
import { MemoryKeyProviderLive } from "../src/keys/memory-key-provider";
import {
  chatScope,
  ledgerChannelScope,
  ledgerScope,
  mailScope,
  orgScope,
  parseKeyScope,
} from "../src/scopes/scope";
import { openBytes, sealBytes } from "../src/scopes/scope-keys";
import { envelopeKeyId } from "../src/sealing/envelope";

const Live = KeyringLive.pipe(
  Layer.provideMerge(Layer.merge(MemoryDataKeyStoreLive, MemoryKeyProviderLive))
);

const run = <A, E>(effect: Effect.Effect<A, E, Keyring>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(Live),
      Effect.scoped,
      Effect.provide(TestContext.TestContext)
    )
  );

const text = (value: string) => new TextEncoder().encode(value);

describe("ledger key scope", () => {
  test("names an org's source and one of its targets", () => {
    expect(ledgerScope("org_1", "src_1")).toBe(
      parseKeyScope("ledger:org_1:src_1")
    );
    expect(ledgerScope("org_1", "src_1", "C123")).toBe(
      parseKeyScope("ledger:org_1:src_1:C123")
    );
    expect(ledgerScope("org_1", "src_1")).not.toBe(
      ledgerScope("org_2", "src_1")
    );
  });

  test("names each target generation without aliasing the legacy target or other generations", () => {
    const first = ledgerChannelScope("org_1", "src_1", "C1", 1);
    expect(first).toBe(parseKeyScope("ledger:org_1:src_1:C1:1"));
    expect(first).not.toBe(ledgerScope("org_1", "src_1", "C1"));
    expect(first).not.toBe(ledgerChannelScope("org_1", "src_1", "C1", 2));
  });

  test("rejects empty, deeper or spaced ledger scopes", () => {
    for (const raw of [
      "ledger:",
      "ledger:src_1",
      "ledger:org_1:src_1:",
      "ledger:org_1:src_1:C1:x",
      "ledger:org_1:src_1:C1:0",
      "ledger:org_1:src_1:C1:01",
      "ledger:org_1:src_1:C1:1:2",
      "ledger:org_1:src 1",
    ]) {
      expect(() => parseKeyScope(raw)).toThrow();
    }
  });

  test("leaves the Workspace scopes as they were", () => {
    expect([chatScope("w"), mailScope("m"), orgScope("o")]).toEqual(
      ["chat:w", "mail:m", "org:o"].map((raw) => parseKeyScope(raw))
    );
    for (const raw of ["chat:w:x", "org:o:x", "mail:", "team:t"]) {
      expect(() => parseKeyScope(raw)).toThrow();
    }
  });

  test("a destroyed ledger scope cannot be opened, evidence quotes included", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const channel = ledgerScope("org_1", "src_1", "C1");
        const sibling = ledgerScope("org_1", "src_1", "C2");
        const keys = yield* keyring.forScope(channel);
        const event = sealBytes(keys, "ledger.events.body", text("ship it"));
        const quote = sealBytes(keys, "ledger.link_log.evidence", text("it"));
        const kept = yield* keyring.forScope(sibling);
        const other = sealBytes(kept, "ledger.events.body", text("other"));
        yield* keyring.destroy(channel);
        const refusal = (sealed: Uint8Array) =>
          Effect.flip(keyring.keyById(keyIdFromBytes(envelopeKeyId(sealed))));
        return {
          scope: (yield* Effect.flip(keyring.forScope(channel)))._tag,
          event: (yield* refusal(event))._tag,
          quote: (yield* refusal(quote))._tag,
          sibling: new TextDecoder().decode(
            openBytes(
              yield* keyring.forScope(sibling),
              "ledger.events.body",
              other
            )
          ),
        };
      })
    );
    expect(result).toEqual({
      scope: "KeyDestroyed",
      event: "KeyDestroyed",
      quote: "KeyDestroyed",
      sibling: "other",
    });
  });
});
