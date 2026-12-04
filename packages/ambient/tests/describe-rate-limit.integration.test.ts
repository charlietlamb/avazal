import { expect } from "bun:test";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import {
  Array as Arr,
  ConfigProvider,
  Effect,
  Exit,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  DescribeRateLimit,
  DescribeRateLimitLive,
} from "../src/services/describe-rate-limit";

const memberNamed = (organizationId: string, userId: string) =>
  Schema.decodeUnknownSync(Member)({
    _tag: "Member",
    userId,
    organizationId,
    memberId: `m_${userId}`,
    role: "member",
  });

const limiter = Effect.provide(DescribeRateLimit, DescribeRateLimitLive);

const rateLimited = (retryAfterSeconds: number) =>
  Exit.fail(
    expect.objectContaining({ _tag: "RateLimited", retryAfterSeconds })
  );

it.live(TestDatabase, 30_000)("describe rate limit", (it) => {
  it.effect(
    "DS-07: two instances on one store share the limit, so the 31st call across both is RateLimited",
    () =>
      Effect.gen(function* () {
        const member = memberNamed("o_ds07_shared", "u_1");
        const [first, second] = yield* Effect.all([limiter, limiter]);
        const exits = yield* Effect.forEach(Arr.range(1, 30), (call) =>
          Effect.exit((call % 2 === 0 ? first : second).check(member))
        );
        expect(exits.every(Exit.isSuccess)).toBe(true);
        expect(yield* Effect.exit(first.check(member))).toEqual(rateLimited(2));
        expect(yield* Effect.exit(second.check(member))).toEqual(
          rateLimited(2)
        );
      })
  );

  it.effect("DS-07: the limit is per member", () =>
    Effect.gen(function* () {
      const limit = yield* limiter;
      const busy = memberNamed("o_ds07_member", "u_1");
      yield* Effect.forEach(Arr.range(1, 30), () => limit.check(busy));
      expect(yield* Effect.exit(limit.check(busy))).toEqual(rateLimited(2));
      expect(
        yield* Effect.exit(limit.check(memberNamed("o_ds07_member", "u_2")))
      ).toEqual(Exit.void);
    })
  );

  it.effect("DS-07: one call frees up every two seconds after a burst", () =>
    Effect.gen(function* () {
      const limit = yield* limiter;
      const member = memberNamed("o_ds07_refill", "u_1");
      yield* Effect.forEach(Arr.range(1, 30), () => limit.check(member));
      yield* TestClock.adjust("2 seconds");
      expect(yield* Effect.exit(limit.check(member))).toEqual(Exit.void);
      expect(yield* Effect.exit(limit.check(member))).toEqual(rateLimited(2));
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  it.effect(
    "DS-07: a limit that doesn't divide a minute rounds the interval up to whole milliseconds",
    () =>
      Effect.gen(function* () {
        const limit = yield* limiter.pipe(
          Effect.withConfigProvider(
            ConfigProvider.fromMap(new Map([["TRIGGER_DESCRIBE_LIMIT", "7"]]))
          )
        );
        const member = memberNamed("o_ds07_seven", "u_1");
        const exits = yield* Effect.forEach(Arr.range(1, 7), () =>
          Effect.exit(limit.check(member))
        );
        expect(exits.every(Exit.isSuccess)).toBe(true);
        expect(yield* Effect.exit(limit.check(member))).toEqual(rateLimited(9));
      })
  );
});
