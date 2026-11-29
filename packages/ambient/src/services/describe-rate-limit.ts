import { RateLimited } from "@avazal/schema/errors";
import type { Member } from "@avazal/schema/principal";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  HashMap,
  Layer,
  Option,
  Ref,
} from "effect";

const WINDOW = Duration.minutes(1);

export class DescribeRateLimit extends Context.Tag(
  "@avazal/ambient/DescribeRateLimit"
)<
  DescribeRateLimit,
  {
    readonly check: (member: Member) => Effect.Effect<void, RateLimited>;
  }
>() {}

const keyOf = ({ organizationId, userId }: Member) =>
  `${organizationId}:${userId}`;

export const DescribeRateLimitLive = Layer.effect(
  DescribeRateLimit,
  Effect.gen(function* () {
    const limit = yield* Config.integer("TRIGGER_DESCRIBE_LIMIT").pipe(
      Config.withDefault(30)
    );
    const windowMillis = Duration.toMillis(WINDOW);
    const calls = yield* Ref.make(HashMap.empty<string, readonly number[]>());

    const check = (member: Member) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const key = keyOf(member);
        const retryAfter = yield* Ref.modify(calls, (all) => {
          const recent = Option.getOrElse(
            HashMap.get(all, key),
            (): readonly number[] => []
          ).filter((at) => at > now - windowMillis);
          return recent.length >= limit
            ? [
                Option.map(Arr.head(recent), (first) =>
                  Math.max(1, Math.ceil((first + windowMillis - now) / 1000))
                ),
                HashMap.set(all, key, recent),
              ]
            : [Option.none<number>(), HashMap.set(all, key, [...recent, now])];
        });
        yield* Option.match(retryAfter, {
          onNone: () => Effect.void,
          onSome: (retryAfterSeconds) =>
            Effect.fail(
              new RateLimited({
                message: "Too many descriptions right now",
                retryAfterSeconds,
              })
            ),
        });
      }).pipe(Effect.withSpan("DescribeRateLimit.check"));

    return DescribeRateLimit.of({ check });
  })
);
