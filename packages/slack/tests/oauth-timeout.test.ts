import { expect, test } from "bun:test";
import { HttpClient } from "@effect/platform";
import { Effect, Fiber, Schema, TestClock, TestContext } from "effect";
import { postOAuth } from "../src/oauth";

const Hanging = HttpClient.make(() => Effect.never);

test("an OAuth call to a host that never answers times out", async () => {
  const error = await Effect.runPromise(
    Effect.gen(function* () {
      const fiber = yield* postOAuth(
        "https://slack.test/api/oauth.v2.access",
        { code: "abc" },
        Schema.Struct({})
      ).pipe(Effect.flip, Effect.fork);
      yield* TestClock.adjust("31 seconds");
      return yield* Fiber.join(fiber);
    }).pipe(
      Effect.provideService(HttpClient.HttpClient, Hanging),
      Effect.provide(TestContext.TestContext)
    )
  );
  expect(error).toMatchObject({
    _tag: "SlackOAuthError",
    reason: "https://slack.test/api/oauth.v2.access: timed out",
  });
});
