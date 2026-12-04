import type { TokenSource } from "@avazal/harnesses/harness";
import type { HarnessError } from "@avazal/harnesses/harness-error";
import type { OAuthSecret } from "@avazal/harnesses/schema/secret";
import { Clock, Duration, Effect, SynchronizedRef } from "effect";

const EARLY = Duration.seconds(60);

export type Renew = (
  current: OAuthSecret
) => Effect.Effect<OAuthSecret, HarnessError>;

export const refreshingToken = (initial: OAuthSecret, renew: Renew) =>
  Effect.map(
    SynchronizedRef.make(initial),
    (ref): TokenSource =>
      SynchronizedRef.modifyEffect(ref, (current) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          if (current.expiresAt.getTime() - now > Duration.toMillis(EARLY)) {
            return [current.accessToken, current] as const;
          }
          const next = yield* renew(current);
          return [next.accessToken, next] as const;
        })
      )
  );
