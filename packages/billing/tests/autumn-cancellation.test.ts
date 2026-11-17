import { describe, expect, test } from "bun:test";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Effect } from "effect";
import { cancelCustomer } from "../src/services/autumn-cancellation";

describe("Autumn cancellation", () => {
  const run = (status: number, body: unknown) => {
    const requests: {
      url: string;
      version: string | undefined;
      body: unknown;
    }[] = [];
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        requests.push({
          url: request.url,
          version: request.headers["x-api-version"],
          body:
            request.body._tag === "Uint8Array"
              ? JSON.parse(new TextDecoder().decode(request.body.body))
              : null,
        });
        return HttpClientResponse.fromWeb(
          request,
          Response.json(body, { status })
        );
      })
    ).pipe(
      HttpClient.mapRequest(
        HttpClientRequest.prependUrl("https://autumn.test")
      ),
      HttpClient.filterStatusOk
    );
    return {
      requests,
      result: Effect.runPromise(
        cancelCustomer(http, { id: "org_remove" }).pipe(Effect.either)
      ),
    };
  };

  test("deletes the customer in Stripe as well so subscriptions cannot keep billing", async () => {
    const { requests, result } = run(200, { success: true });
    expect((await result)._tag).toBe("Right");
    expect(requests).toEqual([
      {
        url: "https://autumn.test/v1/customers.delete",
        version: "2.6.0",
        body: { customer_id: "org_remove", delete_in_stripe: true },
      },
    ]);
  });
  test("is idempotent for a customer already removed", async () => {
    expect((await run(404, {}).result)._tag).toBe("Right");
  });
  test("fails closed on provider errors or a false success response", async () => {
    for (const [status, body] of [
      [500, {}],
      [200, { success: false }],
    ] as const) {
      expect((await run(status, body).result)._tag).toBe("Left");
    }
  });
});
