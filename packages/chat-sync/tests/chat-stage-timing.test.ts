import { expect, test } from "bun:test";
import { Effect, Logger, TestClock, TestContext } from "effect";
import {
  logIngestQueueAge,
  timeChatStage,
} from "../src/services/chat-stage-timing";

test("chat timings log only slow stages without changing the result", async () => {
  const entries: unknown[] = [];
  const logger = Logger.make(({ annotations }) =>
    entries.push(Object.fromEntries(annotations))
  );

  const value = await Effect.runPromise(
    Effect.gen(function* () {
      yield* TestClock.setTime(2000);
      yield* logIngestQueueAge(undefined);
      yield* logIngestQueueAge(1000);
      yield* logIngestQueueAge(500);
      return yield* TestClock.adjust(1250).pipe(
        Effect.as("result"),
        timeChatStage("resolve conversations")
      );
    }).pipe(
      Effect.annotateLogs({ deliveryId: "Ev0RETRY" }),
      Effect.provide(TestContext.TestContext),
      Effect.provide(Logger.replace(Logger.defaultLogger, logger))
    )
  );

  expect(value).toBe("result");
  expect(entries).toEqual([
    { stage: "ingest queue", millis: 1500 },
    { stage: "resolve conversations", millis: 1250 },
  ]);
});
