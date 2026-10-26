import { expect, test } from "bun:test";
import { Effect, Fiber, Layer, Redacted, TestClock, TestContext } from "effect";
import { Connections, makeConnectionsMemory } from "../src/connections";
import {
  BindConnectionsLive,
  ConnectionsSlotLive,
  LateConnectionsLive,
} from "../src/late-connections";

const REF = { accountId: "T1:U1", providerId: "slack", userId: "user_1" };

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

test("late connections answer through the bound connections", async () => {
  const memory = makeConnectionsMemory();
  memory.control.grant(REF.accountId, "xoxp-late");
  const token = await run(
    Effect.flatMap(Connections, (connections) =>
      connections.accessToken(REF)
    ).pipe(
      Effect.provide(
        Layer.mergeAll(
          LateConnectionsLive,
          BindConnectionsLive.pipe(Layer.provide(memory.layer))
        ).pipe(Layer.provide(ConnectionsSlotLive))
      )
    )
  );
  expect(Redacted.value(token)).toBe("xoxp-late");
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
    }).pipe(
      Effect.provide(
        LateConnectionsLive.pipe(Layer.provide(ConnectionsSlotLive))
      )
    )
  );
  expect(failure._tag).toBe("TokenUnavailable");
});
