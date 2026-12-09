import { expect, test } from "bun:test";
import {
  ProductActivity,
  trackProductActivity,
} from "@avazal/config/product-activity";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { HttpServerRequest } from "@effect/platform";
import { Deferred, Effect, Redacted } from "effect";
import { makeProductActivity } from "../../src/analytics/product-activity";

const vendor = { key: Redacted.make("test-key"), websiteId: "product-only" };
const browser = {
  origin: SITE_ORIGIN,
  "sec-fetch-site": "same-origin",
  cookie: "session=private",
  referer: `${SITE_ORIGIN}/w/private-workspace/private-thread`,
  "user-agent": "private-client",
  "x-forwarded-for": "192.0.2.1",
};

const request = (headers: HeadersInit, method = "POST") =>
  HttpServerRequest.fromWeb(
    new Request("https://api.avazal.com/private-operation", { method, headers })
  );

test("only same-origin product writes without GPC or DNT may be counted", async () => {
  const events: string[] = [];
  const analytics = ProductActivity.of({
    track: (action) => Effect.asVoid(Effect.sync(() => events.push(action))),
  });
  const track = (incoming: HttpServerRequest.HttpServerRequest) =>
    trackProductActivity("inbox_updated", incoming).pipe(
      Effect.provideService(ProductActivity, analytics)
    );

  await Effect.runPromise(
    Effect.forEach(
      [
        request(browser),
        request(browser, "GET"),
        request({ ...browser, origin: "https://admin.avazal.com" }),
        request({ ...browser, "sec-fetch-site": "same-site" }),
        request({ ...browser, "sec-fetch-site": "cross-site" }),
        request({ origin: SITE_ORIGIN }),
        request({ ...browser, authorization: "Bearer private" }),
        request({ ...browser, "sec-gpc": "1" }),
        request({ ...browser, dnt: "1" }),
      ],
      track
    )
  );
  expect(events).toEqual(["inbox_updated"]);
});

test("payload is anonymous and delivery is nonblocking, capped and aborted", async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const bothStarted = yield* Deferred.make<void>();
      const bothAborted = yield* Deferred.make<void>();
      const calls: { url: string; init: RequestInit }[] = [];
      let aborts = 0;
      const activity = yield* makeProductActivity(
        vendor,
        (url, init) =>
          new Promise<Response>((_resolve, reject) => {
            calls.push({ url, init });
            if (calls.length === 2) {
              Effect.runSync(Deferred.succeed(bothStarted, undefined));
            }
            init.signal?.addEventListener("abort", () => {
              aborts += 1;
              if (aborts === 2) {
                Effect.runSync(Deferred.succeed(bothAborted, undefined));
              }
              reject(new Error("timeout"));
            });
          })
      );

      const record = (action: "inbox_updated" | "workspace_sent") =>
        trackProductActivity(action, request(browser)).pipe(
          Effect.provideService(ProductActivity, activity)
        );
      yield* record("inbox_updated");
      yield* record("workspace_sent");
      yield* Deferred.await(bothStarted).pipe(Effect.timeout(1000));
      yield* record("workspace_sent");
      yield* Effect.yieldNow();
      expect(
        calls.map(({ url, init }) => ({
          url,
          method: init.method,
          redirect: init.redirect,
          headers: Object.fromEntries(new Headers(init.headers)),
          body: JSON.parse(String(init.body)),
        }))
      ).toEqual(
        ["inbox_updated", "workspace_sent"].map((action) => ({
          url: "https://basket.databuddy.cc/track",
          method: "POST",
          redirect: "error",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer test-key",
          },
          body: {
            websiteId: "product-only",
            name: "authenticated_product_activity",
            properties: { action },
          },
        }))
      );
      yield* Deferred.await(bothAborted).pipe(Effect.timeout(2500));
    }).pipe(Effect.scoped)
  );
});
