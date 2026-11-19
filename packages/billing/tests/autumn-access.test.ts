import { expect, test } from "bun:test";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Deferred, Effect, Fiber, Layer, Option, Redacted } from "effect";
import { Billing } from "../src/ports/billing";
import { AutumnBillingLive } from "../src/services/autumn-billing";
import { AutumnConfig } from "../src/services/autumn-config";

test("a cancelled request does not cancel the access check other requests share", async () => {
  const result = await Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const reply = yield* Deferred.make<void>();
    const requests: unknown[] = [];
    const client = HttpClient.make(
      (request: HttpClientRequest.HttpClientRequest) =>
        Effect.gen(function* () {
          requests.push(request.url);
          yield* Deferred.succeed(started, undefined);
          yield* Deferred.await(reply);
          return HttpClientResponse.fromWeb(
            request,
            Response.json({
              products: [{ id: "pro", name: "Pro", status: "active" }],
              features: {},
            })
          );
        })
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
    const customer = { id: "org_shared" };

    const cancelled = yield* Effect.fork(billing.hasAccess(customer));
    yield* Deferred.await(started);
    const waiting = yield* Effect.fork(billing.hasAccess(customer));
    yield* Effect.yieldNow();
    yield* Fiber.interrupt(cancelled);
    yield* Deferred.succeed(reply, undefined);

    return { access: yield* Fiber.join(waiting), requests: requests.length };
  }).pipe(Effect.runPromise);

  expect(result).toEqual({ access: true, requests: 1 });
});
