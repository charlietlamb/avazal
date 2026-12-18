import { describe, expect, test } from "bun:test";
import { HttpClient } from "@effect/platform";
import {
  Effect,
  Layer,
  Logger,
  Option,
  Redacted,
  Ref,
  TestClock,
  TestContext,
} from "effect";
import { Billing } from "../src/ports/billing";
import { AutumnBillingLive } from "../src/services/autumn-billing";
import { AutumnConfig } from "../src/services/autumn-config";

const withAutumn = <A>(
  program: (autumn: {
    readonly billing: typeof Billing.Service;
    readonly requests: Ref.Ref<number>;
  }) => Effect.Effect<A>
) =>
  Effect.gen(function* () {
    const requests = yield* Ref.make(0);
    const client = HttpClient.make(() =>
      Ref.update(requests, (n) => n + 1).pipe(Effect.zipRight(Effect.never))
    );
    const billing = yield* Billing.pipe(
      Effect.provide(
        AutumnBillingLive.pipe(
          Layer.provide(
            Layer.mergeAll(
              Layer.succeed(HttpClient.HttpClient, client),
              Layer.succeed(AutumnConfig, {
                apiUrl: "https://autumn.test",
                secretKey: Option.some(Redacted.make("am_sk_test")),
              })
            )
          )
        )
      )
    );
    return yield* program({ billing, requests });
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

const customer = { id: "org_slow" };

const settle = Effect.repeatN(Effect.yieldNow(), 20);

describe("AutumnBilling when Autumn hangs", () => {
  test("usage tracking stops after three timed out attempts", async () => {
    const messages: unknown[] = [];
    const capture = Logger.replace(
      Logger.defaultLogger,
      Logger.make(({ message }) => {
        messages.push(message);
      })
    );
    const requests = await withAutumn(({ billing, requests }) =>
      Effect.gen(function* () {
        yield* billing.track(customer, "emails");
        for (let attempt = 0; attempt < 3; attempt++) {
          yield* settle;
          yield* TestClock.adjust("3 seconds");
        }
        yield* settle;
        yield* TestClock.adjust("1 minute");
        return yield* Ref.get(requests);
      }).pipe(Effect.provide(capture))
    );

    expect(requests).toBe(3);
    expect(messages.flat()).toContain("usage not tracked");
  });
});
