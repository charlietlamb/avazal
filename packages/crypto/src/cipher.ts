import { Context, Effect, Layer } from "effect";
import { keyIdFromBytes } from "./data-key-id";
import { envelopeKeyId, openEnvelope } from "./envelope";
import {
  type KeyDestroyed,
  type KeyUnavailable,
  OpenError,
  SealError,
} from "./errors";
import { liveKey } from "./key-material";
import { Keyring } from "./keyring";
import type { KeyScope } from "./scope";
import { sealBytes } from "./scope-keys";

export interface CipherShape {
  readonly open: (
    aad: string,
    sealed: Uint8Array
  ) => Effect.Effect<Uint8Array, OpenError | KeyDestroyed | KeyUnavailable>;
  readonly seal: (
    scope: KeyScope,
    aad: string,
    plaintext: Uint8Array
  ) => Effect.Effect<Uint8Array, SealError | KeyDestroyed | KeyUnavailable>;
}

export class Cipher extends Context.Tag("@avazal/crypto/Cipher")<
  Cipher,
  CipherShape
>() {}

const asOpenError = (cause: unknown) =>
  cause instanceof OpenError
    ? cause
    : new OpenError({ reason: "sealed value could not be opened" });

export const CipherLive = Layer.effect(
  Cipher,
  Effect.gen(function* () {
    const keyring = yield* Keyring;
    return Cipher.of({
      seal: (scope, aad, plaintext) =>
        keyring.forScope(scope).pipe(
          Effect.flatMap((keys) =>
            Effect.try({
              try: () => sealBytes(keys, aad, plaintext),
              catch: (cause) =>
                cause instanceof SealError
                  ? cause
                  : new SealError({ reason: "seal failed" }),
            })
          ),
          Effect.withSpan("Cipher.seal")
        ),
      open: (aad, sealed) =>
        Effect.try({
          try: () => keyIdFromBytes(envelopeKeyId(sealed)),
          catch: asOpenError,
        }).pipe(
          Effect.flatMap(keyring.keyById),
          Effect.flatMap((material) =>
            Effect.try({
              try: () =>
                openEnvelope(
                  liveKey(
                    material,
                    material.content,
                    () => new OpenError({ reason: "key material was evicted" })
                  ),
                  aad,
                  sealed
                ),
              catch: asOpenError,
            })
          ),
          Effect.withSpan("Cipher.open")
        ),
    });
  })
);
