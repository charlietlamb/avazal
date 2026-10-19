import type { Priority } from "@avazal/mail/mail-provider";
import { Config, Context, Effect, Layer, RateLimiter, Ref } from "effect";

export const METHOD_UNITS = {
  "users.getProfile": 1,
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
    priority: Priority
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
    const spent = yield* Ref.make(0);

    return GmailQuota.of({
      charge: (method, calls, priority) => (effect) => {
        const cost = METHOD_UNITS[method] * calls;
        const projectLimited = project(
          Effect.zipRight(
            Ref.update(spent, (total) => total + cost),
            effect
          )
        ).pipe(RateLimiter.withCost(cost));
        return priority === "backfill"
          ? backfill(projectLimited).pipe(RateLimiter.withCost(cost))
          : projectLimited;
      },
      spent: Ref.get(spent),
    });
  })
);
