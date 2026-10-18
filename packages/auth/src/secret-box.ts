import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { AuthConfig } from "./config";

export class SecretBoxError extends Schema.TaggedError<SecretBoxError>()(
  "SecretBoxError",
  { reason: Schema.String }
) {}

export interface SecretBoxShape {
  readonly open: (sealed: string) => Effect.Effect<string, SecretBoxError>;
  readonly seal: (plaintext: string) => Effect.Effect<string, SecretBoxError>;
}

export class SecretBox extends Context.Tag("@avazal/auth/SecretBox")<
  SecretBox,
  SecretBoxShape
>() {}

export const makeSecretBox = (secret: Redacted.Redacted<string>) =>
  SecretBox.of({
    seal: (plaintext) =>
      Effect.tryPromise({
        try: () =>
          symmetricEncrypt({ key: Redacted.value(secret), data: plaintext }),
        catch: () => new SecretBoxError({ reason: "seal failed" }),
      }).pipe(Effect.withSpan("SecretBox.seal")),
    open: (sealed) =>
      Effect.tryPromise({
        try: () =>
          symmetricDecrypt({ key: Redacted.value(secret), data: sealed }),
        catch: () => new SecretBoxError({ reason: "open failed" }),
      }).pipe(Effect.withSpan("SecretBox.open")),
  });

export const SecretBoxLive = Layer.effect(
  SecretBox,
  Effect.map(AuthConfig, (config) => makeSecretBox(config.secret))
);
