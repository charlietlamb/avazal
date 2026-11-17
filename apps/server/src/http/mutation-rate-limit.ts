import { Database } from "@avazal/db/client";
import { requestRateLimit } from "@avazal/db/schema";
import { RateLimited } from "@avazal/schema/errors";
import type { UserId } from "@avazal/schema/principal";
import { sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";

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
        const expired = sql`${requestRateLimit.windowStartedAt} <= ${new Date(now - WINDOW_MS)}::timestamptz`;
        const rows = yield* Effect.promise(() =>
          db
            .insert(requestRateLimit)
            .values({ userId, windowStartedAt: new Date(now), count: 1 })
            .onConflictDoUpdate({
              target: requestRateLimit.userId,
              set: {
                windowStartedAt: sql`case when ${expired} then ${new Date(now)}::timestamptz else ${requestRateLimit.windowStartedAt} end`,
                count: sql`case when ${expired} then 1 else ${requestRateLimit.count} + 1 end`,
              },
            })
            .returning({
              count: requestRateLimit.count,
              windowStartedAt: requestRateLimit.windowStartedAt,
            })
        ).pipe(
          Effect.catchAllCause(() =>
            Effect.logWarning("mutation rate limit unavailable").pipe(
              Effect.as([])
            )
          )
        );
        const row = rows[0];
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
