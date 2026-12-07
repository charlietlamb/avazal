import { optionalRedacted } from "@avazal/config";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Context, Duration, Effect, Layer, Option, Redacted } from "effect";
import { type Brand, BrandResponse, brandOf } from "./brand-profile";

const API_URL = "https://api.context.dev/v1/brand/retrieve";
const LOOKUP_DEADLINE = Duration.seconds(60);
const REQUEST_TIMEOUT = Duration.seconds(75);

export interface BrandLookupShape {
  readonly lookup: (domain: string) => Effect.Effect<Option.Option<Brand>>;
}

export class BrandLookup extends Context.Tag("@avazal/brand/BrandLookup")<
  BrandLookup,
  BrandLookupShape
>() {}

export const BrandLookupLive = Layer.effect(
  BrandLookup,
  Effect.gen(function* () {
    const apiKey = yield* optionalRedacted("CONTEXT_API_KEY");
    if (Option.isNone(apiKey)) {
      yield* Effect.logWarning(
        "Context.dev is not configured, brands are not looked up"
      );
      return BrandLookup.of({ lookup: () => Effect.succeedNone });
    }
    const http = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);

    const lookup = (domain: string) =>
      HttpClientRequest.post(API_URL).pipe(
        HttpClientRequest.bearerToken(Redacted.value(apiKey.value)),
        HttpClientRequest.bodyUnsafeJson({
          type: "by_domain",
          domain,
          timeoutOpts: {
            milliseconds: Duration.toMillis(LOOKUP_DEADLINE),
            behavior: "return-partial",
          },
        }),
        http.execute,
        Effect.flatMap(HttpClientResponse.schemaBodyJson(BrandResponse)),
        Effect.timeout(REQUEST_TIMEOUT),
        Effect.map((response) => Option.fromNullable(brandOf(response))),
        Effect.catchAll((error) =>
          Effect.logWarning("brand lookup failed").pipe(
            Effect.annotateLogs({ reason: String(error) }),
            Effect.as(Option.none<Brand>())
          )
        ),
        Effect.withSpan("BrandLookup.lookup"),
        Effect.annotateLogs({ domain })
      );

    return BrandLookup.of({ lookup });
  })
);
