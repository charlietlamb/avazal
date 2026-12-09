import { Auth } from "@avazal/auth";
import {
  PRODUCT_ACTIVITY_BODY_LIMIT,
  PRODUCT_ACTIVITY_PATH,
  PRODUCT_ORIGIN,
  ProductSurface,
} from "@avazal/schema/analytics/product-activity";
import { Config, Effect, Option, Redacted, Schema } from "effect";
import { withBoundedBody } from "../http/bounded-body";
import { makeBulkhead } from "../http/bulkhead";
import type { Fetch } from "../http/server-busy";

const TRACK = "https://basket.databuddy.cc/track";
const decode = Schema.decodeUnknownOption(ProductSurface);

interface Vendor {
  readonly key: Redacted.Redacted<string>;
  readonly websiteId: string;
}

export const productActivity =
  (
    vendor: Vendor,
    authorized: (headers: Headers) => Promise<boolean>,
    send: (url: string, init: RequestInit) => Promise<Response> = fetch
  ): Fetch =>
  async (request) => {
    const headers = request.headers;
    if (request.method !== "POST") {
      return new Response(null, { status: 405 });
    }
    if (
      headers.get("origin") !== PRODUCT_ORIGIN ||
      headers.get("sec-fetch-site") !== "same-origin"
    ) {
      return new Response(null, { status: 403 });
    }
    if (headers.get("sec-gpc") === "1" || headers.get("dnt") === "1") {
      return new Response(null, { status: 204 });
    }
    return await withBoundedBody(
      request,
      { bytes: PRODUCT_ACTIVITY_BODY_LIMIT, millis: 1000 },
      async (bounded) => {
        const surface = decode(await bounded.json().catch(() => undefined));
        if (Option.isNone(surface)) {
          return new Response(null, { status: 400 });
        }
        if (!(await authorized(headers).catch(() => false))) {
          return new Response(null, { status: 401 });
        }
        const result = await send(TRACK, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${Redacted.value(vendor.key)}`,
          },
          body: JSON.stringify({
            websiteId: vendor.websiteId,
            name: "authenticated_app_view",
            properties: { surface: surface.value },
          }),
          redirect: "error",
          signal: AbortSignal.timeout(1500),
        }).catch(() => undefined);
        await result?.body?.cancel().catch(() => undefined);
        return new Response(null, { status: result?.ok ? 204 : 503 });
      }
    );
  };

export const withProductActivity = (fallback: Fetch) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const vendor = yield* Config.all({
      key: Config.redacted("PRODUCT_DATABUDDY_API_KEY"),
      websiteId: Config.string("PRODUCT_DATABUDDY_WEBSITE_ID"),
    }).pipe(
      Effect.option,
      Effect.map(
        Option.filter(({ key, websiteId }) =>
          Boolean(Redacted.value(key) && websiteId)
        )
      )
    );
    const analytics = Option.map(vendor, (config) =>
      productActivity(config, async (headers) =>
        Boolean(
          await auth.api.getSession({
            headers,
            query: { disableCookieCache: true },
          })
        )
      )
    );

    const gate = yield* makeBulkhead({ running: 2, queued: 0, wait: 0 });

    return (request: Request) => {
      if (new URL(request.url).pathname !== PRODUCT_ACTIVITY_PATH) {
        return fallback(request);
      }
      return Option.isSome(analytics)
        ? Effect.runPromise(
            gate(Effect.promise(() => analytics.value(request))).pipe(
              Effect.map(
                Option.getOrElse(() => new Response(null, { status: 503 }))
              )
            )
          )
        : Promise.resolve(new Response(null, { status: 204 }));
    };
  });
