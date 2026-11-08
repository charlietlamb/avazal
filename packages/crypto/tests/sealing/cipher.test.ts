import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { Keyring } from "../../src/keys/keyring";
import { CryptoMemoryLive } from "../../src/layers";
import { chatScope, mailScope } from "../../src/scopes/scope";
import { openBytes, sealBytes } from "../../src/scopes/scope-keys";
import { Cipher } from "../../src/sealing/cipher";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const run = <A, E>(effect: Effect.Effect<A, E, Keyring | Cipher>) =>
  Effect.runPromise(Effect.provide(effect, CryptoMemoryLive));

const fail = <A, E>(effect: Effect.Effect<A, E, Keyring | Cipher>) =>
  Effect.runPromise(Effect.provide(Effect.flip(effect), CryptoMemoryLive));

const SCOPE = chatScope("chws_one");
const AAD = "chat_messages:content:chcv_1/1700000000.0001";
const SEAL_COUNT = 100_000;

describe("cipher", () => {
  test("sealed bytes carry version, key id, nonce and tag around the ciphertext", async () => {
    const { sealed, keyId } = await run(
      Effect.gen(function* () {
        const keys = yield* (yield* Keyring).forScope(SCOPE);
        return {
          sealed: sealBytes(keys, AAD, new TextEncoder().encode("abc")),
          keyId: keys.current.idBytes,
        };
      })
    );
    expect(sealed.length).toBe(1 + 16 + 12 + 3 + 16);
    expect(sealed[0]).toBe(1);
    expect(Buffer.from(sealed.subarray(1, 17)).equals(keyId)).toBe(true);
    expect(Buffer.from(sealed).includes("abc")).toBe(false);
  });

  test("the Cipher service seals by scope and opens by key id", async () => {
    const opened = await run(
      Effect.gen(function* () {
        const cipher = yield* Cipher;
        const sealed = yield* cipher.seal(SCOPE, AAD, Buffer.from("hi"));
        return Buffer.from(yield* cipher.open(AAD, sealed)).toString();
      })
    );
    expect(opened).toBe("hi");
  });

  test("a value moved to another row or column fails to open", async () => {
    const error = await fail(
      Effect.gen(function* () {
        const cipher = yield* Cipher;
        const sealed = yield* cipher.seal(SCOPE, AAD, Buffer.from("hi"));
        return yield* cipher.open(
          "chat_messages:content:chcv_1/1700000000.0002",
          sealed
        );
      })
    );
    expect(error._tag).toBe("OpenError");
  });

  test("a tampered byte fails to open", async () => {
    const error = await fail(
      Effect.gen(function* () {
        const cipher = yield* Cipher;
        const sealed = yield* cipher.seal(SCOPE, AAD, Buffer.from("hello"));
        const flipped = sealed.length - 20;
        sealed[flipped] = ((sealed.at(flipped) ?? 0) + 1) % 256;
        return yield* cipher.open(AAD, sealed);
      })
    );
    expect(error._tag).toBe("OpenError");
  });

  test("another scope's keys cannot open a value", async () => {
    const thrown = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const mine = yield* keyring.forScope(SCOPE);
        const theirs = yield* keyring.forScope(mailScope("macc_other"));
        const sealed = sealBytes(mine, AAD, Buffer.from("x"));
        return Effect.runSync(
          Effect.flip(
            Effect.try({
              try: () => openBytes(theirs, AAD, sealed),
              catch: (cause) => cause,
            })
          )
        );
      })
    );
    expect(thrown).toMatchObject({ _tag: "OpenError" });
  });

  test("a destroyed scope key fails with KeyDestroyed and a new key is minted", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const cipher = yield* Cipher;
        const before = yield* keyring.forScope(SCOPE);
        const sealed = yield* cipher.seal(SCOPE, AAD, Buffer.from("gone"));
        const destroyed = yield* keyring.destroy(SCOPE);
        const error = yield* Effect.flip(cipher.open(AAD, sealed));
        const after = yield* keyring.create(SCOPE);
        const syncError = Effect.runSync(
          Effect.flip(
            Effect.try({
              try: () => openBytes(after, AAD, sealed),
              catch: (cause) => cause,
            })
          )
        );
        return {
          destroyed: destroyed.length,
          error: error._tag,
          syncError,
          newKey: after.current.id !== before.current.id,
          oldWiped: before.current.state.live,
        };
      })
    );
    expect(result).toMatchObject({
      destroyed: 1,
      error: "KeyDestroyed",
      syncError: { _tag: "KeyDestroyed" },
      newKey: true,
      oldWiped: false,
    });
  });

  test("rotation keeps old values readable and seals new ones with the new key", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const old = yield* keyring.forScope(SCOPE);
        const sealedOld = sealBytes(old, AAD, encoder.encode("before"));
        const rotated = yield* keyring.rotate(SCOPE);
        const sealedNew = sealBytes(rotated, AAD, encoder.encode("after"));
        return {
          versions: rotated.live.length,
          changed: rotated.current.id !== old.current.id,
          old: decoder.decode(openBytes(rotated, AAD, sealedOld)),
          fresh: decoder.decode(openBytes(rotated, AAD, sealedNew)),
          newKeyId: Buffer.from(sealedNew.subarray(1, 17)).equals(
            rotated.current.idBytes
          ),
        };
      })
    );
    expect(result).toEqual({
      versions: 2,
      changed: true,
      old: "before",
      fresh: "after",
      newKeyId: true,
    });
  });

  test("nonces are unique across a hundred thousand seals", async () => {
    const unique = await run(
      Effect.gen(function* () {
        const keys = yield* (yield* Keyring).forScope(SCOPE);
        const seen = new Set<string>();
        const plaintext = Buffer.from("n");
        for (let index = 0; index < SEAL_COUNT; index += 1) {
          const sealed = sealBytes(keys, AAD, plaintext);
          seen.add(Buffer.from(sealed.subarray(17, 29)).toString("base64"));
        }
        return seen.size;
      })
    );
    expect(unique).toBe(SEAL_COUNT);
  }, 60_000);
});
