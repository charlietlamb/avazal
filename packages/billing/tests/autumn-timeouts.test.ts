import { describe, expect, test } from "bun:test";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Effect,
  Fiber,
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

type Reply = "hang" | "granted" | "pending";

const customerOf = (reply: Exclude<Reply, "hang">) => ({
  products:
    reply === "granted" ? [{ id: "pro", name: "Pro", status: "active" }] : [],
  features: {},
});

const withAutumn = <A>(
  program: (autumn: {
    readonly billing: typeof Billing.Service;
    readonly reply: Ref.Ref<Reply>;
    readonly requests: Ref.Ref<number>;
  }) => Effect.Effect<A>
) =>
  Effect.gen(function* () {
    const reply = yield* Ref.make<Reply>("hang");
    const requests = yield* Ref.make(0);
    const client = HttpClient.make(
      (request: HttpClientRequest.HttpClientRequest) =>
        Ref.update(requests, (n) => n + 1).pipe(
          Effect.zipRight(Ref.get(reply)),
          Effect.flatMap((current) =>
            current === "hang"
              ? Effect.never
              : Effect.succeed(
                  HttpClientResponse.fromWeb(
                    request,
                    Response.json(customerOf(current))
                  )
                )
          )
        )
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
    return yield* program({ billing, reply, requests });
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

const customer = { id: "org_slow" };

const settle = Effect.repeatN(Effect.yieldNow(), 20);

describe("AutumnBilling when Autumn hangs", () => {
  test("an access check gives up after 2.5 s and lets the request through", () =>
    withAutumn(({ billing, requests }) =>
      Effect.gen(function* () {
        const check = yield* Effect.fork(billing.hasAccess(customer));
        yield* settle;
        yield* TestClock.adjust("2499 millis");
        expect(Option.isNone(yield* Fiber.poll(check))).toBe(true);
        yield* TestClock.adjust("1 millis");
        expect(yield* Fiber.join(check)).toBe(true);

        expect(yield* billing.hasAccess(customer)).toBe(true);
        expect(yield* Ref.get(requests)).toBe(1);
      })
    ));

  test("a stale grant is served at once while Autumn is revalidated, and kept when revalidation times out", () =>
    withAutumn(({ billing, reply, requests }) =>
      Effect.gen(function* () {
        yield* Ref.set(reply, "granted");
        expect(yield* billing.hasAccess(customer)).toBe(true);

        yield* Ref.set(reply, "hang");
        yield* TestClock.adjust("6 minutes");
        expect(yield* billing.hasAccess(customer)).toBe(true);
        yield* settle;
        expect(yield* Ref.get(requests)).toBe(2);

        yield* TestClock.adjust("2500 millis");
        yield* settle;
        expect(yield* billing.hasAccess(customer)).toBe(true);
        expect(yield* Ref.get(requests)).toBe(2);
      })
    ));

  test("revalidation still revokes a lapsed grant", () =>
    withAutumn(({ billing, reply }) =>
      Effect.gen(function* () {
        yield* Ref.set(reply, "granted");
        expect(yield* billing.hasAccess(customer)).toBe(true);

        yield* Ref.set(reply, "pending");
        yield* TestClock.adjust("6 minutes");
        expect(yield* billing.hasAccess(customer)).toBe(true);
        yield* settle;
        expect(yield* billing.hasAccess(customer)).toBe(false);
      })
    ));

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
