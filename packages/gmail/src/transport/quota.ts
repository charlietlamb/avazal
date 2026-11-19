import type { Priority } from "@avazal/mail/ports/mail-provider";
import {
  Config,
  Context,
  Effect,
  Layer,
  RateLimiter,
  Ref,
  Scope,
  SynchronizedRef,
} from "effect";

const METHOD_UNITS = {
  "users.getProfile": 1,
  "labels.get": 1,
  "messages.list": 5,
  "messages.get": 5,
  "messages.batchModify": 50,
  "messages.attachments.get": 5,
  "messages.send": 100,
  "history.list": 2,
  "users.watch": 100,
  "users.stop": 1,
  "settings.sendAs.list": 1,
} as const;

export type GmailMethod = keyof typeof METHOD_UNITS;

export interface GmailQuotaShape {
  readonly charge: (
    method: GmailMethod,
    calls: number,
    priority: Priority,
    user: string
  ) => <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
  readonly spent: Effect.Effect<number>;
}

export class GmailQuota extends Context.Tag("@avazal/gmail/GmailQuota")<
  GmailQuota,
  GmailQuotaShape
>() {}

export const GmailQuotaLive = Layer.scoped(
  GmailQuota,
  Effect.gen(function* () {
    const unitsPerMinute = yield* Config.integer(
      "GMAIL_QUOTA_UNITS_PER_MINUTE"
    ).pipe(Config.withDefault(1_200_000));
    const project = yield* RateLimiter.make({
      limit: unitsPerMinute,
      interval: "1 minute",
      algorithm: "token-bucket",
    });
    const backfill = yield* RateLimiter.make({
      limit: Math.floor(unitsPerMinute / 2),
      interval: "1 minute",
      algorithm: "token-bucket",
    });
    const userUnitsPerMinute = yield* Config.integer(
      "GMAIL_USER_UNITS_PER_MINUTE"
    ).pipe(Config.withDefault(6000));
    const scope = yield* Effect.scope;
    const clock = yield* Effect.clock;
    const users = yield* SynchronizedRef.make(
      new Map<string, RateLimiter.RateLimiter>()
    );
    const userLimiter = (user: string) =>
      SynchronizedRef.modifyEffect(users, (limiters) => {
        const existing = limiters.get(user);
        return existing
          ? Effect.succeed([existing, limiters] as const)
          : RateLimiter.make({
              limit: userUnitsPerMinute,
              interval: "1 minute",
              algorithm: "token-bucket",
            }).pipe(
              Scope.extend(scope),
              Effect.withClock(clock),
              Effect.map(
                (limiter) =>
                  [limiter, new Map(limiters).set(user, limiter)] as const
              )
            );
      });
    const spent = yield* Ref.make(0);

    return GmailQuota.of({
      charge: (method, calls, priority, user) => (effect) =>
        Effect.flatMap(userLimiter(user), (perUser) => {
          const cost = METHOD_UNITS[method] * calls;
          const projectLimited = project(
            Effect.zipRight(
              Ref.update(spent, (total) => total + cost),
              effect
            )
          ).pipe(RateLimiter.withCost(cost));
          const userLimited = perUser(projectLimited).pipe(
            RateLimiter.withCost(Math.min(cost, userUnitsPerMinute))
          );
          return priority === "backfill"
            ? backfill(userLimited).pipe(RateLimiter.withCost(cost))
            : userLimited;
        }),
      spent: Ref.get(spent),
    });
  })
);
