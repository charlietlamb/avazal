import {
  RateBudgets,
  RateBudgetsLive,
} from "@avazal/chat/repositories/rate-budgets";
import { RateLimited } from "@avazal/schema/errors";
import type { Member } from "@avazal/schema/principal";
import { Config, Context, Duration, Effect, Layer } from "effect";

const WINDOW = Duration.minutes(1);

export class DescribeRateLimit extends Context.Tag(
  "@avazal/ambient/DescribeRateLimit"
)<
  DescribeRateLimit,
  {
    readonly check: (member: Member) => Effect.Effect<void, RateLimited>;
  }
>() {}

const keyOf = ({ organizationId, userId }: Member) => ({
  provider: "avazal",
  workspaceExternalId: organizationId,
  bucket: `trigger-describe:${userId}`,
});

export const DescribeRateLimitLive = Layer.effect(
  DescribeRateLimit,
  Effect.gen(function* () {
    const limit = yield* Config.integer("TRIGGER_DESCRIBE_LIMIT").pipe(
      Config.withDefault(30)
    );
    const budgets = yield* RateBudgets;
    const interval = Duration.millis(
      Math.ceil(Duration.toMillis(WINDOW) / limit)
    );

    const check = (member: Member) =>
      budgets.reserve(keyOf(member), interval, Duration.zero, limit).pipe(
        Effect.asVoid,
        Effect.catchTag("RateLimited", ({ retryAfter }) =>
          Effect.fail(
            new RateLimited({
              message: "Too many descriptions right now",
              retryAfterSeconds: Math.max(
                1,
                Math.ceil(Duration.toSeconds(retryAfter))
              ),
            })
          )
        ),
        Effect.withSpan("DescribeRateLimit.check")
      );

    return DescribeRateLimit.of({ check });
  })
).pipe(Layer.provide(RateBudgetsLive));
