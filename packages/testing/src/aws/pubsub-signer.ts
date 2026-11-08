import { Clock, Context, Effect, Layer } from "effect";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const KEY_ID = "pubsub-test-key";
const TOKEN_TTL_SECONDS = 3600;

export interface PushClaims {
  readonly audience: string;
  readonly email: string;
}

export interface PubSubSignerShape {
  readonly jwksUrl: string;
  readonly sign: (claims: PushClaims) => Effect.Effect<string>;
}

export class PubSubSigner extends Context.Tag("@avazal/testing/PubSubSigner")<
  PubSubSigner,
  PubSubSignerShape
>() {}

export const PubSubSignerLive = Layer.scoped(
  PubSubSigner,
  Effect.gen(function* () {
    const { privateKey, publicKey } = yield* Effect.promise(() =>
      generateKeyPair("RS256")
    );
    const jwk = yield* Effect.promise(() => exportJWK(publicKey));
    const jwks = { keys: [{ ...jwk, kid: KEY_ID, alg: "RS256", use: "sig" }] };
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port: 0,
          fetch: () => Response.json(jwks),
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );

    return PubSubSigner.of({
      jwksUrl: `http://127.0.0.1:${server.port}/certs`,
      sign: ({ audience, email }) =>
        Effect.gen(function* () {
          const issuedAt = Math.floor((yield* Clock.currentTimeMillis) / 1000);
          return yield* Effect.promise(() =>
            new SignJWT({ email, email_verified: true })
              .setProtectedHeader({ alg: "RS256", kid: KEY_ID, typ: "JWT" })
              .setIssuer("https://accounts.google.com")
              .setAudience(audience)
              .setSubject(email)
              .setIssuedAt(issuedAt)
              .setExpirationTime(issuedAt + TOKEN_TTL_SECONDS)
              .sign(privateKey)
          );
        }),
    });
  })
);
