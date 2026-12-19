import { expect, test } from "bun:test";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import {
  Duration,
  Effect,
  Either,
  Fiber,
  Layer,
  Option,
  Redacted,
  TestClock,
  TestContext,
  Tracer,
} from "effect";
import { SlackConfig } from "../../src/config";
import { Empty } from "../../src/schemas/responses";
import { SlackWire, SlackWireLive } from "../../src/transport/wire";

test("files.info traces the total reserved wait without changing attempts", async () => {
  const spans: Tracer.Span[] = [];
  let reservations = 0;
  let requests = 0;
  const dependencies = Layer.mergeAll(
    Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        Effect.sync(() => {
          requests += 1;
          return HttpClientResponse.fromWeb(
            request,
            requests === 1
              ? new Response("", { status: 503 })
              : Response.json({ ok: false, error: "access_denied" })
          );
        })
      )
    ),
    Layer.succeed(RateBudgets, {
      reserve: () => Effect.sync(() => Duration.millis(++reservations * 600)),
      penalize: () => Effect.void,
    }),
    Layer.succeed(SlackConfig, {
      apiUrl: "http://slack.test/api",
      appId: Option.none(),
      appListed: true,
      canvasRichWrites: true,
      appToken: Option.none(),
      signingSecret: Option.none(),
      socketMode: false,
    })
  );
  const call = Effect.gen(function* () {
    const slack = yield* SlackWire;
    const fiber = yield* Effect.fork(
      slack
        .call("files.info", { file: "fixture-file" }, Empty, {
          token: Redacted.make("fixture-token"),
          teamId: "fixture-team",
        })
        .pipe(Effect.either)
    );
    yield* TestClock.adjust("599 millis");
    expect(requests).toBe(0);
    yield* TestClock.adjust("1 millis");
    expect(requests).toBe(1);
    yield* TestClock.adjust("10 seconds");
    const result = yield* Fiber.join(fiber);
    expect(Either.isLeft(result) && result.left._tag).toBe("SlackApiError");
  }).pipe(Effect.provide(SlackWireLive.pipe(Layer.provide(dependencies))));

  await Effect.runPromise(
    Tracer.tracerWith((tracer) =>
      call.pipe(
        Effect.withTracer(
          Tracer.make({
            context: (f, fiber) => tracer.context(f, fiber),
            span: (...args) => {
              const span = tracer.span(...args);
              if (span.name === "SlackWire.call") {
                spans.push(span);
              }
              return span;
            },
          })
        )
      )
    ).pipe(Effect.provide(TestContext.TestContext))
  );
  expect({ reservations, requests }).toEqual({ reservations: 2, requests: 2 });
  expect(
    spans.map((span) =>
      Object.fromEntries(
        [...span.attributes].filter(([key]) => key !== "code.stacktrace")
      )
    )
  ).toEqual([{ method: "files.info", "budget.reserved_wait_ms": 1800 }]);
});
