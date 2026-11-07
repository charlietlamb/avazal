import { Context, type Effect, type Redacted } from "effect";
import type { KeyUnavailable } from "../errors";
import type { KeyScope } from "../scopes/scope";

interface GeneratedKey {
  readonly masterKeyId: string;
  readonly plaintext: Redacted.Redacted<Buffer>;
  readonly wrapped: Uint8Array;
}

export interface KeyProviderShape {
  readonly generate: (
    scope: KeyScope
  ) => Effect.Effect<GeneratedKey, KeyUnavailable>;
  readonly unwrap: (
    scope: KeyScope,
    masterKeyId: string,
    wrapped: Uint8Array
  ) => Effect.Effect<Redacted.Redacted<Buffer>, KeyUnavailable>;
}

export class KeyProvider extends Context.Tag("@avazal/crypto/KeyProvider")<
  KeyProvider,
  KeyProviderShape
>() {}
