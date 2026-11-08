import { expect, test } from "bun:test";
import {
  Clock,
  Effect,
  Fiber,
  Layer,
  Redacted,
  TestClock,
  TestContext,
} from "effect";
import {
  Connections,
  makeConnectionsMemory,
} from "../src/connections/connections";
import {
  BindConnectionsLive,
  LateConnectionsLive,
} from "../src/connections/late-connections";

const REF = { accountId: "T1:U1", providerId: "slack", userId: "user_1" };

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

test("late connections answer through the bound connections", async () => {
  const memory = makeConnectionsMemory();
  memory.control.grant(REF.accountId, "xoxp-late");
  let sleeps = 0;
  const clock = Clock.make();
  const tokens = await run(
    Effect.flatMap(Connections, (connections) =>
      Effect.all([
        connections.accessToken(REF),
        connections.refreshAccessToken(REF),
        connections.refreshToken(REF),
      ])
    ).pipe(
      Effect.withClock({
        ...clock,
        sleep: (duration) =>
          Effect.suspend(() => {
            sleeps += 1;
            return clock.sleep(duration);
          }),
      }),
      Effect.provide(
        BindConnectionsLive.pipe(
          Layer.provide(memory.layer),
          Layer.provideMerge(LateConnectionsLive)
        )
      )
    )
  );
  expect(sleeps).toBe(0);
  expect(tokens.map(Redacted.value)).toEqual([
    "xoxp-late",
    "xoxp-late",
    "xoxp-late",
  ]);
});

test("late connections give up when nothing ever binds them", async () => {
  const failure = await run(
    Effect.gen(function* () {
      const connections = yield* Connections;
      const fiber = yield* Effect.fork(
        Effect.flip(connections.accessToken(REF))
      );
      yield* TestClock.adjust("6 seconds");
      return yield* Fiber.join(fiber);
    }).pipe(Effect.provide(LateConnectionsLive))
  );
  expect(failure._tag).toBe("TokenUnavailable");
});
