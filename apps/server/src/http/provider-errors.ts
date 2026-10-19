import type { ProviderError } from "@avazal/mail/errors";
import { RateLimited, ReconnectRequired } from "@avazal/schema/errors";
import { Duration, Effect, Match } from "effect";

export const providerFailure = (
  error: ProviderError
): Effect.Effect<never, ReconnectRequired | RateLimited> =>
  Match.value(error).pipe(
    Match.tag("AuthRevoked", () => Effect.fail(new ReconnectRequired())),
    Match.tag("RateLimited", ({ retryAfter }) =>
      Effect.fail(
        new RateLimited({
          retryAfterSeconds: Math.ceil(Duration.toSeconds(retryAfter)),
        })
      )
    ),
    Match.orElse(Effect.die)
  );
