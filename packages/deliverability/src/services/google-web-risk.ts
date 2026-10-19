import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Clock,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Ref,
  Schema,
} from "effect";
import { WebRisk } from "../ports/web-risk";
import { WebRiskConfig } from "./web-risk-config";

const THREAT_TYPES = ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"];
const SAFE_FOR = Duration.minutes(5);
const LOOKUP_CONCURRENCY = 4;

const SearchResponse = Schema.Struct({
  threat: Schema.optional(
    Schema.Struct({
      threatTypes: Schema.Array(Schema.String),
      expireTime: Schema.DateFromString,
    })
  ),
});

interface Cached {
  readonly expiresAt: number;
  readonly unsafe: boolean;
}

export const GoogleWebRiskLive = Layer.effect(
  WebRisk,
  Effect.gen(function* () {
    const config = yield* WebRiskConfig;
    const http = yield* HttpClient.HttpClient;
    const cache = yield* Ref.make(new Map<string, Cached>());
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
        const now = yield* Clock.currentTimeMillis;
        return body.threat === undefined
          ? { unsafe: false, expiresAt: now + Duration.toMillis(SAFE_FOR) }
          : { unsafe: true, expiresAt: body.threat.expireTime.getTime() };
      });

    const lookup = (url: string) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const hit = (yield* Ref.get(cache)).get(url);
        if (hit !== undefined && hit.expiresAt > now) {
          return hit.unsafe;
        }
        const fresh = yield* search(url);
        yield* Ref.update(cache, (current) => new Map(current).set(url, fresh));
        return fresh.unsafe;
      }).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("Web Risk lookup failed").pipe(
            Effect.annotateLogs({ reason: String(error) }),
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
