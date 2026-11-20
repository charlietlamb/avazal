import { describe, expect, test } from "bun:test";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import { Billing, BillingUnavailable } from "../src/ports/billing";
import { AutumnBillingLive } from "../src/services/autumn-billing";
import { AutumnConfig } from "../src/services/autumn-config";

const autumn = (reply: (body: unknown) => Response) => {
  const checks: unknown[] = [];
  const client = HttpClient.make(
    (request: HttpClientRequest.HttpClientRequest) =>
      Effect.sync(() => {
        const body =
          request.body._tag === "Uint8Array"
            ? JSON.parse(new TextDecoder().decode(request.body.body))
            : null;
        checks.push(body);
        return HttpClientResponse.fromWeb(request, reply(body));
      })
  );
  const layer = AutumnBillingLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(HttpClient.HttpClient, client),
        Layer.succeed(AutumnConfig, {
          apiUrl: "https://autumn.test",
          secretKey: Option.some(Redacted.make("am_sk_test")),
        })
      )
    )
  );
  const entitled = (customerId: string) =>
    Effect.runPromise(
      Effect.flatMap(Billing, (billing) =>
        billing.entitled({ id: customerId }, "change_requests")
      ).pipe(Effect.provide(layer))
    );
  return { checks, entitled };
};

describe("AutumnBilling.entitled", () => {
  test("asks Autumn whether the workspace has the feature", async () => {
    const { checks, entitled } = autumn((body) =>
      Response.json({
        allowed: (body as { customer_id: string }).customer_id === "org_yes",
      })
    );
    expect(await entitled("org_yes")).toBe(true);
    expect(await entitled("org_no")).toBe(false);
    expect(checks).toEqual([
      { customer_id: "org_yes", feature_id: "change_requests" },
      { customer_id: "org_no", feature_id: "change_requests" },
    ]);
  });

  test("treats an Autumn failure as not entitled", async () => {
    const { entitled } = autumn(() => new Response("{}", { status: 500 }));
    expect(await entitled("org_yes")).toBe(false);
  });
});

describe("AutumnBilling without a secret key", () => {
  test("every workspace has access and every entitlement, nothing is tracked and there is no account", async () => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const billing = yield* Billing;
        const customer = { id: "org_unconfigured" };
        return {
          entitled: yield* billing.entitled(customer, "change_requests"),
          access: yield* billing.hasAccess(customer),
          registered: yield* billing.register(customer),
          tracked: yield* billing.track(customer, "emails"),
          account: yield* Effect.flip(billing.account(customer)),
        };
      }).pipe(
        Effect.provide(
          AutumnBillingLive.pipe(
            Layer.provide(
              Layer.mergeAll(
                Layer.succeed(
                  HttpClient.HttpClient,
                  HttpClient.make(() => Effect.die("no request expected"))
                ),
                Layer.succeed(AutumnConfig, {
                  apiUrl: "https://autumn.test",
                  secretKey: Option.none(),
                })
              )
            )
          )
        )
      )
    );
    expect(result).toEqual({
      entitled: true,
      access: true,
      registered: undefined,
      tracked: undefined,
      account: new BillingUnavailable({ reason: "Autumn is not configured" }),
    });
  });
});
