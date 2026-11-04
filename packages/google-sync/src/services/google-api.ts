import {
  type HttpClient,
  type HttpClientError,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Clock,
  Data,
  Duration,
  Effect,
  ParseResult,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { AuthRevoked, Transient } from "../domain/errors";
import { TOKEN_REFRESH_FAILED } from "../domain/sync-resource";

type TokenLookup<Id> = (
  accountId: Id
) => Effect.Effect<Redacted.Redacted<string>, AuthRevoked | Transient>;

export interface GoogleTokens<Id> {
  readonly accessToken: TokenLookup<Id>;
  readonly refreshAccessToken: TokenLookup<Id>;
}

type GoogleFailure = HttpClientError.HttpClientError | ParseResult.ParseError;

/* Parse issues are logged by path only, so a payload never reaches the log. */
const failureDetail = (error: GoogleFailure) =>
  ParseResult.isParseError(error)
    ? ParseResult.ArrayFormatter.formatErrorSync(error)
        .map((issue) => `${issue._tag} at ${issue.path.join(".") || "root"}`)
        .join(", ")
    : error.reason;

export const logGoogleFailure = (message: string) => (error: GoogleFailure) =>
  Effect.logWarning(message).pipe(
    Effect.annotateLogs({ error: error._tag, detail: failureDetail(error) })
  );

export const decodeGoogleJson = <A, I>(
  schema: Schema.Schema<A, I>,
  body: string,
  reason: string
) =>
  Schema.decodeUnknown(Schema.parseJson(schema))(body).pipe(
    Effect.tapError(logGoogleFailure(reason)),
    Effect.mapError(() => new Transient({ reason }))
  );

class Unauthorized extends Data.TaggedError("Unauthorized") {}

const unlessUnauthorized =
  <E>(failure: () => E) =>
  (response: HttpClientResponse.HttpClientResponse) =>
    response.status === 401 ? Effect.fail(failure()) : Effect.succeed(response);

/* Sends with the stored token, and once more with a refreshed one when Google
   answers 401; a second 401 means the grant is gone. */
export const authorizedClient = <Id>(
  http: HttpClient.HttpClient,
  tokens: GoogleTokens<Id>,
  service: string,
  timeout: Duration.Duration
) => {
  const send =
    (request: HttpClientRequest.HttpClientRequest) =>
    (token: Redacted.Redacted<string>) =>
      http
        .execute(HttpClientRequest.bearerToken(request, Redacted.value(token)))
        .pipe(
          Effect.tapError(logGoogleFailure(`${service} request failed`)),
          Effect.mapError(
            () => new Transient({ reason: `${service} request failed` })
          )
        );
  return (accountId: Id, request: HttpClientRequest.HttpClientRequest) =>
    tokens.accessToken(accountId).pipe(
      Effect.flatMap(send(request)),
      Effect.flatMap(unlessUnauthorized(() => new Unauthorized())),
      Effect.catchTag("Unauthorized", () =>
        tokens
          .refreshAccessToken(accountId)
          .pipe(
            Effect.flatMap(send(request)),
            Effect.flatMap(unlessUnauthorized(() => new AuthRevoked()))
          )
      ),
      Effect.timeoutFail({
        duration: timeout,
        onTimeout: () =>
          new Transient({ reason: `${service} request timed out` }),
      })
    );
};

/* Retry-After is either delay-seconds or an HTTP date. */
export const retryAfter = (
  header: string | undefined,
  fallback: Duration.Duration
) =>
  Effect.map(Clock.currentTimeMillis, (now) => {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Duration.seconds(seconds);
    }
    const at = header === undefined ? Number.NaN : Date.parse(header);
    return Number.isNaN(at) ? fallback : Duration.millis(Math.max(0, at - now));
  });

export const transientBackoff = (retries: number) =>
  Schedule.exponential("200 millis").pipe(
    Schedule.jittered,
    Schedule.intersect(Schedule.recurs(retries))
  );

/* Token refresh failures are counted by the token policy, so retrying them
   would trip reauth several times faster. */
export const isRetryableTransient = (error: unknown) =>
  error instanceof Transient && error.reason !== TOKEN_REFRESH_FAILED;
