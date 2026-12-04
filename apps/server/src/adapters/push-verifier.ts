import {
  apiOriginsOf,
  PublicOriginsConfig,
} from "@avazal/schema/public/origins";
import { HttpApiError } from "@effect/platform";
import { Clock, Config, Context, Effect, Layer } from "effect";
import { createRemoteJWKSet, jwtVerify } from "jose";

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export interface PushVerifierShape {
  readonly verify: (
    authorization: string | undefined
  ) => Effect.Effect<void, HttpApiError.Unauthorized>;
}

export class PushVerifier extends Context.Tag("@avazal/server/PushVerifier")<
  PushVerifier,
  PushVerifierShape
>() {}

const audiencesFromOrigins = Config.map(PublicOriginsConfig, (origins) =>
  apiOriginsOf(origins).map((origin) => `${origin}/webhooks/gmail`)
);

const pushVerifierConfig = Config.all({
  jwksUrl: Config.string("GMAIL_PUSH_JWKS_URL").pipe(
    Config.withDefault("https://www.googleapis.com/oauth2/v3/certs")
  ),
  audience: Config.array(Config.string(), "GMAIL_PUSH_AUDIENCE").pipe(
    Config.orElse(() => audiencesFromOrigins)
  ),
  serviceAccount: Config.string("GMAIL_PUSH_SERVICE_ACCOUNT").pipe(
    Config.withDefault("gmail-push-invoker@avazal-prod.iam.gserviceaccount.com")
  ),
});

export type PushVerifierConfig = Config.Config.Success<
  typeof pushVerifierConfig
>;

export const makePushVerifier = (config: PushVerifierConfig) => {
  const keys = createRemoteJWKSet(new URL(config.jwksUrl));
  return PushVerifier.of({
    verify: (authorization) =>
      Effect.gen(function* () {
        const token = authorization?.startsWith("Bearer ")
          ? authorization.slice("Bearer ".length)
          : undefined;
        if (!token) {
          return yield* new HttpApiError.Unauthorized();
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        const { payload } = yield* Effect.tryPromise({
          try: () =>
            jwtVerify(token, keys, {
              issuer: GOOGLE_ISSUERS,
              audience: config.audience,
              currentDate: now,
            }),
          catch: () => new HttpApiError.Unauthorized(),
        });
        if (
          payload.email !== config.serviceAccount ||
          payload.email_verified !== true
        ) {
          return yield* new HttpApiError.Unauthorized();
        }
      }).pipe(Effect.withSpan("PushVerifier.verify")),
  });
};

export const PushVerifierLive = Layer.effect(
  PushVerifier,
  pushVerifierConfig.pipe(Effect.map(makePushVerifier))
);
