import { expect } from "bun:test";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Redacted } from "effect";
import { DataKeyStore } from "../../src/keys/data-keys/data-key-store";
import { DataKeyStoreLive } from "../../src/keys/data-keys/data-key-store-live";
import { KeyProvider } from "../../src/keys/key-provider";
import { Keyring, KeyringLive } from "../../src/keys/keyring";
import { KmsKeyProviderLive } from "../../src/keys/kms-key-provider";
import { chatScope, mailScope } from "../../src/scopes/scope";
import { openBytes, sealBytes } from "../../src/scopes/scope-keys";
import { Cipher, CipherLive } from "../../src/sealing/cipher";
import { TestKmsKey } from "./localstack-kms";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const Live = CipherLive.pipe(
  Layer.provideMerge(KeyringLive),
  Layer.provideMerge(DataKeyStoreLive),
  Layer.provideMerge(KmsKeyProviderLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(TestKmsKey)
);

const SCOPE = chatScope("chws_kms");
const AAD = "chat_messages:content:c/1";

it.live(Live)("keyring on LocalStack KMS", (it) => {
  it.effect("wraps data keys with the scope as encryption context", () =>
    Effect.gen(function* () {
      const provider = yield* KeyProvider;
      const generated = yield* provider.generate(SCOPE);
      const unwrapped = yield* provider.unwrap(
        SCOPE,
        generated.masterKeyId,
        generated.wrapped
      );
      const wrongContext = yield* Effect.flip(
        provider.unwrap(
          mailScope("macc_x"),
          generated.masterKeyId,
          generated.wrapped
        )
      );
      expect(Redacted.value(unwrapped).length).toBe(32);
      expect(
        Buffer.from(generated.wrapped).includes(Redacted.value(unwrapped))
      ).toBe(false);
      expect(wrongContext._tag).toBe("KeyUnavailable");
    })
  );

  it.effect("stores only wrapped keys and opens values after a restart", () =>
    Effect.gen(function* () {
      const keyring = yield* Keyring;
      const keys = yield* keyring.forScope(SCOPE);
      const sealed = sealBytes(keys, AAD, encoder.encode("kms canary"));
      const [row] = yield* (yield* DataKeyStore).scopeKeys(SCOPE);
      const fresh = yield* Effect.provide(
        Effect.flatMap(Keyring, (other) => other.forScope(SCOPE)),
        KeyringLive.pipe(
          Layer.provide(DataKeyStoreLive),
          Layer.provide(KmsKeyProviderLive)
        )
      ).pipe(Effect.scoped);
      expect(row?.kmsKeyId).toContain("arn:aws:kms");
      expect(row?.wrappedKey?.length).toBeGreaterThan(32);
      expect(fresh.current.id).toBe(keys.current.id);
      expect(decoder.decode(openBytes(fresh, AAD, sealed))).toBe("kms canary");
    })
  );

  it.effect("the Cipher service round trips through KMS", () =>
    Effect.gen(function* () {
      const cipher = yield* Cipher;
      const sealed = yield* cipher.seal(SCOPE, AAD, Buffer.from("via cipher"));
      const opened = yield* cipher.open(AAD, sealed);
      expect(Buffer.from(opened).toString()).toBe("via cipher");
    })
  );
});
