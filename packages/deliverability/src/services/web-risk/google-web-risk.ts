import { summarizeCause } from "@avazal/crypto/log-redaction";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Cache,
  Cause,
  Clock,
  Duration,
  Effect,
  Exit,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { WebRisk } from "../../ports/web-risk";
import { DEFAULT_WEB_RISK_TIMEOUT, WebRiskConfig } from "./web-risk-config";

const THREAT_TYPES = ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"];
const SAFE_FOR = Duration.minutes(5);
const LOOKUP_CONCURRENCY = 4;
const CACHE_CAPACITY = 10_000;

const SearchResponse = Schema.Struct({
  threat: Schema.optional(
    Schema.Struct({
      threatTypes: Schema.Array(Schema.String),
      expireTime: Schema.DateFromString,
    })
  ),
});

interface Verdict {
  readonly unsafe: boolean;
  readonly validFor: Duration.Duration;
}

export const GoogleWebRiskLive = Layer.effect(
  WebRisk,
  Effect.gen(function* () {
    const config = yield* WebRiskConfig;
    const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient);
    if (Option.isNone(config.apiKey)) {
      yield* Effect.logWarning(
        "Web Risk is not configured, links are not checked"
      );
      return WebRisk.of({ unsafe: () => Effect.succeed([]) });
    }
    const key = config.apiKey.value;

    const search = (url: string) =>
      Effect.gen(function* () {
        const query = new URLSearchParams([
          ...THREAT_TYPES.map(
            (type) => ["threatTypes", type] as [string, string]
          ),
          ["uri", url],
        ]);
        const response = yield* http.execute(
          HttpClientRequest.get(
            `${config.apiUrl}/v1/uris:search?${query}`
          ).pipe(
            HttpClientRequest.setHeader("x-goog-api-key", Redacted.value(key))
          )
        );
        const body =
          yield* HttpClientResponse.schemaBodyJson(SearchResponse)(response);
        if (body.threat === undefined) {
          return { unsafe: false, validFor: SAFE_FOR } satisfies Verdict;
        }
        const now = yield* Clock.currentTimeMillis;
        return {
          unsafe: true,
          validFor: Duration.millis(
            Math.max(0, body.threat.expireTime.getTime() - now)
          ),
        } satisfies Verdict;
      }).pipe(Effect.timeout(config.timeout ?? DEFAULT_WEB_RISK_TIMEOUT));

    const cache = yield* Cache.makeWith({
      capacity: CACHE_CAPACITY,
      lookup: search,
      timeToLive: Exit.match({
        onFailure: () => Duration.zero,
        onSuccess: (verdict) => verdict.validFor,
      }),
    });

    const lookup = (url: string) =>
      cache.get(url).pipe(
        Effect.map((verdict) => verdict.unsafe),
        Effect.catchAll((error) =>
          Effect.logWarning("Web Risk lookup failed").pipe(
            Effect.annotateLogs({ failure: summarizeCause(Cause.fail(error)) }),
            Effect.zipRight(cache.invalidate(url)),
            Effect.as(false)
          )
        )
      );

    return WebRisk.of({
      unsafe: (urls) =>
        Effect.forEach(
          urls,
          (url) => Effect.map(lookup(url), (unsafe) => (unsafe ? [url] : [])),
          { concurrency: LOOKUP_CONCURRENCY }
        ).pipe(
          Effect.map((found) => found.flat()),
          Effect.withSpan("WebRisk.unsafe")
        ),
    });
  })
);
