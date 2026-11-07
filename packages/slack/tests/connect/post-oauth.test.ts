import { expect, test } from "bun:test";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Effect, Fiber, Schema, TestClock, TestContext } from "effect";
import { postOAuth } from "../../src/auth/oauth";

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

const answering = (status: number, body: string) =>
  HttpClient.make((request) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(request, new Response(body, { status }))
    )
  );

const failureFor = (status: number, body: string) =>
  Effect.runPromise(
    postOAuth("https://slack.test/api/auth.test", {}, Schema.Struct({})).pipe(
      Effect.flip,
      Effect.provideService(HttpClient.HttpClient, answering(status, body))
    )
  );

test("OAuth failures keep Slack's reason and name 5xx and 429 answers", async () => {
  expect(
    (await failureFor(200, '{"ok":false,"error":"invalid_code"}')).reason
  ).toBe("https://slack.test/api/auth.test: invalid_code");
  expect((await failureFor(503, "<html>down</html>")).reason).toBe(
    "https://slack.test/api/auth.test: http 503"
  );
  expect((await failureFor(429, "")).reason).toBe(
    "https://slack.test/api/auth.test: ratelimited"
  );
  expect((await failureFor(200, "not json")).reason).toBe(
    "https://slack.test/api/auth.test: ParseError"
  );
});
