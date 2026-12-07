import { slackApiUrl } from "@avazal/config";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import { Duration, Effect, Layer, Schema } from "effect";
import {
  SlackApi,
  SlackApiError,
  type SlackRequest,
  SlackUnreachable,
} from "./slack-api";

const CALL_TIMEOUT = Duration.seconds(20);
const RATE_LIMITED = 429;
const DEFAULT_RETRY_AFTER_SECONDS = 30;

const Reply = Schema.Struct({
  ok: Schema.Boolean,
  error: Schema.optional(Schema.String),
});
const decodeReply = Schema.decodeUnknownEither(Reply);

const requestOf = <A, I>(baseUrl: string, request: SlackRequest<A, I>) => {
  const post = HttpClientRequest.post(`${baseUrl}/${request.method}`);
  const authed =
    request.auth._tag === "user"
      ? HttpClientRequest.bearerToken(post, request.auth.token)
      : HttpClientRequest.basicAuth(post, request.auth.id, request.auth.secret);
  return request.json === undefined
    ? HttpClientRequest.bodyUrlParams(authed, request.params ?? {})
    : HttpClientRequest.bodyUnsafeJson(authed, request.json);
};

const retryAfterOf = (response: HttpClientResponse.HttpClientResponse) => {
  const seconds = Number(response.headers["retry-after"]);
  return Number.isFinite(seconds) && seconds > 0
    ? seconds
    : DEFAULT_RETRY_AFTER_SECONDS;
};

export const SlackApiLive = Layer.effect(
  SlackApi,
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const baseUrl = yield* slackApiUrl;
    return SlackApi.of({
      call: <A, I>(request: SlackRequest<A, I>) => {
        const unreachable = () =>
          new SlackUnreachable({ method: request.method });
        return Effect.gen(function* () {
          const response = yield* http
            .execute(requestOf(baseUrl, request))
            .pipe(Effect.timeout(CALL_TIMEOUT), Effect.mapError(unreachable));
          if (response.status === RATE_LIMITED) {
            return yield* new SlackApiError({
              method: request.method,
              code: "ratelimited",
              retryAfterSeconds: retryAfterOf(response),
            });
          }
          const body = yield* response.json.pipe(Effect.mapError(unreachable));
          const reply = decodeReply(body);
          if (reply._tag === "Left") {
            return yield* unreachable();
          }
          if (!reply.right.ok) {
            return yield* new SlackApiError({
              method: request.method,
              code: reply.right.error ?? "unknown",
            });
          }
          return yield* Schema.decodeUnknown(request.response)(body).pipe(
            Effect.mapError(unreachable)
          );
        }).pipe(
          Effect.annotateLogs({
            method: request.method,
            ...(request.sourceId === undefined
              ? {}
              : { sourceId: request.sourceId }),
          }),
          Effect.withSpan("SlackApi.call", {
            attributes: { method: request.method },
          })
        );
      },
    });
  })
);
