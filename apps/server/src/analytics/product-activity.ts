import { optionalRedacted, optionalString } from "@avazal/config";
import { ProductActivity } from "@avazal/config/product-activity";
import { Config, Effect, Layer, Option, Redacted } from "effect";

const TRACK = "https://basket.databuddy.cc/track";
const TIMEOUT = 1500;

interface Vendor {
  readonly key: Redacted.Redacted<string>;
  readonly websiteId: string;
}

export const makeProductActivity = (
  vendor: Vendor,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch
) =>
  Effect.gen(function* () {
    const scope = yield* Effect.scope;
    const slots = yield* Effect.makeSemaphore(2);
    return ProductActivity.of({
      track: (action) =>
        Effect.tryPromise(async (signal) => {
          const response = await send(TRACK, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${Redacted.value(vendor.key)}`,
            },
            body: JSON.stringify({
              websiteId: vendor.websiteId,
              name: "authenticated_product_activity",
              properties: { action },
            }),
            redirect: "error",
            signal,
          });
          await response.body?.cancel();
        }).pipe(
          Effect.timeout(TIMEOUT),
          Effect.ignore,
          slots.withPermitsIfAvailable(1),
          Effect.forkIn(scope),
          Effect.asVoid
        ),
    });
  });

export const ProductActivityLive = Layer.scoped(
  ProductActivity,
  Effect.gen(function* () {
    const vendor = Option.all(
      yield* Config.all({
        key: optionalRedacted("PRODUCT_DATABUDDY_API_KEY"),
        websiteId: optionalString("PRODUCT_DATABUDDY_WEBSITE_ID"),
      })
    );
    return Option.isSome(vendor)
      ? yield* makeProductActivity(vendor.value)
      : ProductActivity.of({ track: () => Effect.void });
  })
);
