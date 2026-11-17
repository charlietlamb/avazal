import { Database } from "@avazal/db/client";
import { RateLimited } from "@avazal/schema/errors";
import type { UserId } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer } from "effect";
import { hitMutationWindow } from "./mutation-rate-limit-repository";

export const MUTATIONS_PER_WINDOW = 600;
const WINDOW_MS = 60_000;

export class MutationRateLimit extends Context.Tag(
  "@avazal/server/MutationRateLimit"
)<
  MutationRateLimit,
  { readonly hit: (userId: UserId) => Effect.Effect<void, RateLimited> }
>() {}

export const MutationRateLimitLive = Layer.effect(
  MutationRateLimit,
  Effect.gen(function* () {
    const db = yield* Database;
    const hit = (userId: UserId) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const row = yield* hitMutationWindow(db, userId, now, WINDOW_MS).pipe(
          Effect.catchAllCause(() =>
            Effect.logWarning("mutation rate limit unavailable").pipe(
              Effect.as(undefined)
            )
          )
        );
        if (row !== undefined && row.count > MUTATIONS_PER_WINDOW) {
          return yield* new RateLimited({
            retryAfterSeconds: Math.max(
              1,
              Math.ceil(
                (row.windowStartedAt.getTime() + WINDOW_MS - now) / 1000
              )
            ),
          });
        }
      }).pipe(
        Effect.withSpan("MutationRateLimit.hit"),
        Effect.annotateLogs({ userId })
      );
    return MutationRateLimit.of({ hit });
  })
);
