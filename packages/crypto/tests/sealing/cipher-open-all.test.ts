import { describe, expect, test } from "bun:test";
import { Effect, Either } from "effect";
import { Keyring } from "../../src/keys/keyring";
import { CryptoMemoryLive } from "../../src/layers";
import { chatScope, mailScope } from "../../src/scopes/scope";
import { Cipher } from "../../src/sealing/cipher";

const AAD = "chat_messages:content:chcv_1/1700000000.0001";
const KEPT = chatScope("chws_kept");
const GONE = mailScope("macc_gone");

const describeOpened = (opened: Either.Either<Uint8Array, { _tag: string }>) =>
  Either.match(opened, {
    onLeft: (error) => error._tag,
    onRight: (bytes) => Buffer.from(bytes).toString(),
  });

describe("Cipher.openAll", () => {
  test("opens a mixed batch in order, isolating destroyed, corrupt and misplaced values", async () => {
    const results = await Effect.runPromise(
      Effect.gen(function* () {
        const cipher = yield* Cipher;
        const first = yield* cipher.seal(KEPT, AAD, Buffer.from("one"));
        const second = yield* cipher.seal(KEPT, AAD, Buffer.from("two"));
        const erased = yield* cipher.seal(GONE, AAD, Buffer.from("gone"));
        yield* (yield* Keyring).destroy(GONE);
        const opened = yield* cipher.openAll([
          { aad: AAD, sealed: first },
          { aad: AAD, sealed: erased },
          { aad: AAD, sealed: Uint8Array.of(1, 2, 3) },
          { aad: `${AAD}x`, sealed: second },
          { aad: AAD, sealed: second },
        ]);
        return opened.map(describeOpened);
      }).pipe(Effect.provide(CryptoMemoryLive))
    );
    expect(results).toEqual([
      "one",
      "KeyDestroyed",
      "OpenError",
      "OpenError",
      "two",
    ]);
  });
});
