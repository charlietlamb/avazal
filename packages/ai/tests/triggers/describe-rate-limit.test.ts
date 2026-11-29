import { describe, expect, test } from "bun:test";
import { Member } from "@avazal/schema/principal";
import {
  Array as Arr,
  Effect,
  Exit,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  DescribeRateLimit,
  DescribeRateLimitLive,
} from "../../src/services/triggers/describe-rate-limit";

const memberNamed = (userId: string) =>
  Schema.decodeUnknownSync(Member)({
    _tag: "Member",
    userId,
    organizationId: "o_1",
    memberId: `m_${userId}`,
    role: "member",
  });

const calls = (member: Member, count: number) =>
  Effect.gen(function* () {
    const limit = yield* DescribeRateLimit;
    return yield* Effect.forEach(
      Arr.range(1, count),
      () => Effect.exit(limit.check(member)),
      { concurrency: 1 }
    );
  });

const run = <A>(effect: Effect.Effect<A, never, DescribeRateLimit>) =>
  effect.pipe(
    Effect.provide(DescribeRateLimitLive),
    Effect.provide(TestContext.TestContext),
    Effect.runPromise
  );

describe("DescribeRateLimit", () => {
  test("DS-07: 30 calls in a minute pass and the next is RateLimited", async () => {
    const exits = await run(calls(memberNamed("u_1"), 31));
    expect(exits.slice(0, 30).every(Exit.isSuccess)).toBe(true);
    expect(exits[30]).toEqual(
      Exit.fail(
        expect.objectContaining({
          _tag: "RateLimited",
          retryAfterSeconds: 60,
        })
      )
    );
  });

  test("DS-07: the limit is per member", async () => {
    const exits = await run(
      Effect.gen(function* () {
        yield* calls(memberNamed("u_1"), 30);
        return yield* calls(memberNamed("u_2"), 1);
      })
    );
    expect(exits.every(Exit.isSuccess)).toBe(true);
  });

  test("DS-07: calls are allowed again once the minute has passed", async () => {
    const [limited, later] = await run(
      Effect.gen(function* () {
        const member = memberNamed("u_1");
        const [, over] = yield* Effect.all([
          calls(member, 30),
          calls(member, 1),
        ]);
        yield* TestClock.adjust("61 seconds");
        return [over, yield* calls(member, 1)] as const;
      })
    );
    expect(limited.every(Exit.isFailure)).toBe(true);
    expect(later.every(Exit.isSuccess)).toBe(true);
  });
});
