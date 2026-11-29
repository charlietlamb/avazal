import { describe, expect, test } from "bun:test";
import {
  type Duration,
  Effect,
  Fiber,
  HashMap,
  Logger,
  TestClock,
  TestContext,
} from "effect";
import { replyTo } from "../../src/transport/socket-mode";

interface Logged {
  readonly annotations: Readonly<Record<string, unknown>>;
  readonly message: unknown;
}

const SECRET = "Refund Northwind before Friday";

const payload = {
  type: "block_actions",
  actions: [{ action_id: "Call:owed-done", value: SECRET }],
  message: { text: SECRET },
};

const run = (handlerDelay: Duration.DurationInput) => {
  const logged: Logged[] = [];
  const capture = Logger.make<unknown, void>(({ message, annotations }) => {
    logged.push({
      message,
      annotations: Object.fromEntries(HashMap.toEntries(annotations)),
    });
  });
  return Effect.gen(function* () {
    const fiber = yield* Effect.fork(
      replyTo(
        () => Effect.as(Effect.sleep(handlerDelay), { ok: true }),
        payload
      )
    );
    yield* TestClock.adjust("5 seconds");
    const reply = yield* Fiber.join(fiber);
    return { reply, logged };
  }).pipe(
    Effect.provide(Logger.replace(Logger.defaultLogger, capture)),
    Effect.provide(TestContext.TestContext),
    Effect.runPromise
  );
};

describe("replyTo", () => {
  test("a reply after 2.5s acks empty and logs one warning with the action id and elapsed ms only", async () => {
    const { reply, logged } = await run("3 seconds");
    expect(reply).toBeUndefined();
    expect(logged).toEqual([
      {
        message: ["socket interaction acked empty after 2.5s"],
        annotations: { actionId: "Call:owed-done", elapsedMs: 2500 },
      },
    ]);
    expect(JSON.stringify(logged)).not.toContain(SECRET);
  });

  test("a reply inside the window is returned with no warning", async () => {
    const { reply, logged } = await run("1 second");
    expect(reply).toEqual({ ok: true });
    expect(logged).toEqual([]);
  });
});
