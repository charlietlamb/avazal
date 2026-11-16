import { expect, test } from "bun:test";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { RateLimited } from "@avazal/schema/providers/errors";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Either, Layer, Option, Redacted } from "effect";
import { SlackConfig } from "../../src/config";
import { Empty } from "../../src/schemas/responses";
import { budgetWait, SlackWire, SlackWireLive } from "../../src/transport/wire";

const callHistory = (
  configure: <A, E, R>(call: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
) => {
  const asked: number[] = [];
  let requests = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch() {
      requests += 1;
      return Response.json({ ok: true });
    },
  });
  const budgets = Layer.succeed(
    RateBudgets,
    RateBudgets.of({
      reserve: (_key, _interval, maxWait) => {
        asked.push(Duration.toMillis(maxWait));
        return Effect.fail(
          new RateLimited({ retryAfter: Duration.seconds(5) })
        );
      },
      penalize: () => Effect.void,
    })
  );
  const live = SlackWireLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        FetchHttpClient.layer,
        Layer.succeed(SlackConfig, {
          apiUrl: `http://127.0.0.1:${server.port}`,
          appId: Option.none(),
          appListed: true,
          canvasRichWrites: true,
          appToken: Option.none(),
          signingSecret: Option.none(),
          socketMode: false,
        }),
        budgets
      )
    )
  );
  return Effect.flatMap(SlackWire, (wire) =>
    Effect.either(
      configure(
        wire.call("conversations.history", { channel: "C1" }, Empty, {
          token: Redacted.make("fixture-token"),
          teamId: "T1",
        })
      )
    )
  )
    .pipe(Effect.provide(live), Effect.runPromise)
    .then((result) => ({ asked, requests, result }))
    .finally(() => server.stop(true));
};

test("a call that may not wait for its budget fails at once instead of queueing", async () => {
  const { asked, requests, result } = await callHistory(
    Effect.locally(budgetWait, Duration.zero)
  );
  expect(asked).toEqual([0]);
  expect(requests).toBe(0);
  expect(Either.isLeft(result) && result.left._tag).toBe("RateLimited");
});

test("other calls keep waiting for their budget", async () => {
  const { asked } = await callHistory((call) => call);
  expect(asked).toEqual([10_000, 10_000, 10_000]);
});
