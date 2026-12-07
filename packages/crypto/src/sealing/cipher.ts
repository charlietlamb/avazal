import { Context, Effect, Either, Layer } from "effect";
import {
  KeyDestroyed,
  type KeyUnavailable,
  OpenError,
  SealError,
} from "../errors";
import { type DataKeyId, keyIdFromBytes } from "../keys/data-keys/data-key-id";
import { type KeyMaterial, liveKey } from "../keys/key-material";
import { Keyring } from "../keys/keyring";
import type { KeyScope } from "../scopes/scope";
import { sealBytes } from "../scopes/scope-keys";
import { envelopeKeyId, openEnvelope } from "./envelope";

export interface SealedValue {
  readonly aad: string;
  readonly sealed: Uint8Array;
}

export type Opened = Either.Either<Uint8Array, OpenError | KeyDestroyed>;

export interface CipherShape {
  readonly open: (
    aad: string,
    sealed: Uint8Array
  ) => Effect.Effect<Uint8Array, OpenError | KeyDestroyed | KeyUnavailable>;
  readonly openAll: (
    values: readonly SealedValue[]
  ) => Effect.Effect<readonly Opened[], KeyUnavailable>;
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

const keyIdOf = (sealed: Uint8Array) =>
  Either.try({
    try: () => keyIdFromBytes(envelopeKeyId(sealed)),
    catch: asOpenError,
  });

const openWith = (material: KeyMaterial, { aad, sealed }: SealedValue) =>
  Either.try({
    try: () =>
      openEnvelope(liveKey(material, material.content, "open"), aad, sealed),
    catch: asOpenError,
  });

export const CipherLive = Layer.effect(
  Cipher,
  Effect.gen(function* () {
    const keyring = yield* Keyring;

    const materialOf = (id: DataKeyId) =>
      keyring.keyById(id).pipe(
        Effect.map(Either.right),
        Effect.catchIf(
          (error) =>
            error instanceof OpenError || error instanceof KeyDestroyed,
          (error) => Effect.succeed(Either.left(error))
        )
      );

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
        keyIdOf(sealed).pipe(
          Effect.flatMap(keyring.keyById),
          Effect.flatMap((material) => openWith(material, { aad, sealed })),
          Effect.withSpan("Cipher.open")
        ),
      openAll: (values) =>
        Effect.gen(function* () {
          const ids = values.map(({ sealed }) => keyIdOf(sealed));
          const keys = new Map<
            DataKeyId,
            Either.Either<KeyMaterial, OpenError | KeyDestroyed>
          >();
          for (const id of ids) {
            if (Either.isRight(id) && !keys.has(id.right)) {
              keys.set(id.right, yield* materialOf(id.right));
            }
          }
          return values.map((value, index) =>
            Either.flatMap(ids[index] ?? keyIdOf(value.sealed), (id) =>
              Either.flatMap(
                keys.get(id) ??
                  Either.left(new OpenError({ reason: "unknown key" })),
                (material) => openWith(material, value)
              )
            )
          );
        }).pipe(Effect.withSpan("Cipher.openAll")),
    });
  })
);
