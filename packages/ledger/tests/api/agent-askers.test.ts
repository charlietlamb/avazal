import { describe, expect, test } from "bun:test";
import { Duration, Effect, Option, TestClock, TestContext } from "effect";
import {
  AgentAskers,
  AgentAskersLive,
  ASKER_PREFIX,
} from "../../src/agent/agent-askers";

const run = <A>(effect: Effect.Effect<A, never, AgentAskers>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(AgentAskersLive),
      Effect.provide(TestContext.TestContext)
    )
  );

const asker = { teamId: "T01", userId: "U02" };

describe("AgentAskers", () => {
  test("reads back the Slack user a token was issued for", async () => {
    const [token, read] = await run(
      Effect.gen(function* () {
        const askers = yield* AgentAskers;
        const issued = yield* askers.issue(asker);
        return [issued, yield* askers.read(issued)] as const;
      })
    );
    expect(token.startsWith(ASKER_PREFIX)).toBe(true);
    expect(read).toEqual(Option.some(asker));
  });

  test("forgets tokens after five minutes and never knew unissued ones", async () => {
    const [expired, unknown] = await run(
      Effect.gen(function* () {
        const askers = yield* AgentAskers;
        const issued = yield* askers.issue(asker);
        yield* TestClock.adjust(Duration.minutes(5));
        return [
          yield* askers.read(issued),
          yield* askers.read(`${ASKER_PREFIX}unknown`),
        ] as const;
      })
    );
    expect(expired).toEqual(Option.none());
    expect(unknown).toEqual(Option.none());
  });
});
