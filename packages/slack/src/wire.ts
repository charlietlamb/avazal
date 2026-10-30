import { type ChatProviderError, OutcomeUnknown } from "@avazal/chat/errors";
import { RateBudgets } from "@avazal/chat/rate-budgets";
import {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import { retryAfter, transientBackoff } from "@avazal/google-sync/google-api";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { SlackConfig } from "./config";
import { Envelope } from "./schemas/responses";
import { budgetOf, retriesSafely, type SlackMethod } from "./tiers";

export const SLACK_PROVIDER_ID = "slack";

export class SlackApiError extends Schema.TaggedError<SlackApiError>()(
  "SlackApiError",
  { method: Schema.String, error: Schema.String }
) {}

export type WireError =
  | RateLimited
  | AuthRevoked
  | Transient
  | SlackApiError
  | OutcomeUnknown;

export type Params = Readonly<
  Record<string, string | number | boolean | undefined>
>;

export interface Caller {
  readonly teamId: string | null;
  readonly token: Redacted.Redacted;
}

const AUTH_ERRORS: ReadonlySet<string> = new Set([
  "invalid_auth",
  "not_authed",
  "token_revoked",
  "token_expired",
  "account_inactive",
]);

const UNDECODABLE_RESPONSE = "undecodable_response";

const TRANSIENT_ERRORS: ReadonlySet<string> = new Set([
  "internal_error",
  "fatal_error",
  "service_unavailable",
  "request_timeout",
]);

const REQUEST_TIMEOUT = Duration.seconds(30);
const MAX_BUDGET_WAIT = Duration.seconds(10);
const RATE_LIMIT_FALLBACK = Duration.seconds(30);
const RATE_LIMIT_RETRIES = 2;
const TRANSIENT_RETRIES = 3;

const decodeEnvelope = Schema.decodeUnknownOption(Schema.parseJson(Envelope));

export const formBody = (params: Params) =>
  new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]]
    )
  ).toString();

export const nextCursor = (metadata: {
  readonly response_metadata?: { readonly next_cursor?: string | undefined };
}) =>
  Option.fromNullable(metadata.response_metadata?.next_cursor).pipe(
    Option.filter((cursor) => cursor.length > 0)
  );

const failureOf = (method: string, error: string): WireError => {
  if (AUTH_ERRORS.has(error)) {
    return new AuthRevoked();
  }
  if (TRANSIENT_ERRORS.has(error)) {
    return new Transient({ reason: `slack ${method} ${error}` });
  }
  if (error === "ratelimited") {
    return new RateLimited({ retryAfter: RATE_LIMIT_FALLBACK });
  }
  return new SlackApiError({ method, error });
};

export const readError = (error: WireError): ChatProviderError => {
  switch (error._tag) {
    case "SlackApiError":
      return new Transient({ reason: `slack ${error.method} ${error.error}` });
    case "OutcomeUnknown":
      return new Transient({ reason: error.reason });
    default:
      return error;
  }
};

const isAmbiguous = (error: WireError) =>
  error._tag === "Transient" ||
  (error._tag === "SlackApiError" && error.error === UNDECODABLE_RESPONSE);

const ambiguousOutcome = (method: SlackMethod, error: WireError): WireError =>
  isAmbiguous(error)
    ? new OutcomeUnknown({
        reason:
          error._tag === "Transient"
            ? error.reason
            : `slack ${method} ${UNDECODABLE_RESPONSE}`,
      })
    : error;

const rateLimitRetry = (caller: Caller) =>
  Schedule.identity<WireError>().pipe(
    Schedule.addDelay((error) =>
      error._tag === "RateLimited" && caller.teamId === null
        ? error.retryAfter
        : Duration.zero
    ),
    Schedule.intersect(Schedule.recurs(RATE_LIMIT_RETRIES))
  );

export interface SlackWireShape {
  readonly call: <A, I>(
    method: SlackMethod,
    params: Params,
    schema: Schema.Schema<A, I>,
    caller: Caller,
    multipart?: FormData
  ) => Effect.Effect<A, WireError>;
}

export class SlackWire extends Context.Tag("@avazal/slack/SlackWire")<
  SlackWire,
  SlackWireShape
>() {}

export const SlackWireLive = Layer.effect(
  SlackWire,
  Effect.gen(function* () {
    const config = yield* SlackConfig;
    const http = yield* HttpClient.HttpClient;
    const budgets = yield* RateBudgets;

    const reserve = (method: SlackMethod, teamId: string | null) => {
      if (teamId === null) {
        return Effect.void;
      }
      const budget = budgetOf(method, config.appListed);
      return budgets
        .reserve(
          {
            provider: SLACK_PROVIDER_ID,
            workspaceExternalId: teamId,
            bucket: budget.bucket,
          },
          budget.interval,
          MAX_BUDGET_WAIT
        )
        .pipe(Effect.flatMap((wait) => Effect.sleep(wait)));
    };

    const penalize = (
      method: SlackMethod,
      teamId: string | null,
      wait: Duration.Duration
    ) =>
      teamId === null
        ? Effect.void
        : Effect.flatMap(Clock.currentTimeMillis, (now) =>
            budgets.penalize(
              {
                provider: SLACK_PROVIDER_ID,
                workspaceExternalId: teamId,
                bucket: budgetOf(method, config.appListed).bucket,
              },
              new Date(now + Duration.toMillis(wait))
            )
          );

    const readBody = (response: HttpClientResponse.HttpClientResponse) =>
      response.text.pipe(
        Effect.mapError(() => new Transient({ reason: "slack body unread" }))
      );

    const once = <A, I>(
      method: SlackMethod,
      params: Params,
      schema: Schema.Schema<A, I>,
      caller: Caller,
      multipart?: FormData
    ): Effect.Effect<A, WireError> =>
      Effect.gen(function* () {
        yield* reserve(method, caller.teamId);
        const postRequest = HttpClientRequest.post(
          `${config.apiUrl}/${method}`
        ).pipe(
          HttpClientRequest.bearerToken(Redacted.value(caller.token)),
          multipart === undefined
            ? HttpClientRequest.bodyText(
                formBody(params),
                "application/x-www-form-urlencoded"
              )
            : HttpClientRequest.bodyFormData(multipart)
        );
        const request =
          method === "conversations.declineSharedInvite"
            ? HttpClientRequest.get(
                `${config.apiUrl}/${method}?${formBody(params)}`
              ).pipe(
                HttpClientRequest.bearerToken(Redacted.value(caller.token))
              )
            : postRequest;
        const response = yield* http.execute(request).pipe(
          Effect.mapError(
            () => new Transient({ reason: `slack ${method} unreachable` })
          ),
          Effect.timeoutFail({
            duration: REQUEST_TIMEOUT,
            onTimeout: () =>
              new Transient({ reason: `slack ${method} timed out` }),
          })
        );
        if (response.status === 429) {
          const wait = yield* retryAfter(
            response.headers["retry-after"],
            RATE_LIMIT_FALLBACK
          );
          yield* penalize(method, caller.teamId, wait);
          return yield* new RateLimited({ retryAfter: wait });
        }
        const body = yield* readBody(response);
        if (response.status >= 500) {
          return yield* new Transient({
            reason: `slack ${method} ${response.status}`,
          });
        }
        const envelope = decodeEnvelope(body);
        if (Option.isNone(envelope)) {
          return yield* new Transient({
            reason: `slack ${method} undecodable`,
          });
        }
        if (!envelope.value.ok) {
          return yield* Effect.fail(
            failureOf(method, envelope.value.error ?? "unknown_error")
          );
        }
        return yield* Schema.decodeUnknown(Schema.parseJson(schema))(body).pipe(
          Effect.mapError(
            () => new SlackApiError({ method, error: UNDECODABLE_RESPONSE })
          )
        );
      });

    const call = <A, I>(
      method: SlackMethod,
      params: Params,
      schema: Schema.Schema<A, I>,
      caller: Caller,
      multipart?: FormData
    ) =>
      once(method, params, schema, caller, multipart).pipe(
        (attempt) =>
          retriesSafely(method)
            ? Effect.retry(attempt, {
                schedule: transientBackoff(TRANSIENT_RETRIES),
                while: (error) => error._tag === "Transient",
              })
            : Effect.mapError(attempt, (error) =>
                ambiguousOutcome(method, error)
              ),
        Effect.retry({
          schedule: rateLimitRetry(caller),
          while: (error) =>
            error._tag === "RateLimited" &&
            Duration.lessThanOrEqualTo(error.retryAfter, MAX_BUDGET_WAIT),
        }),
        Effect.withSpan("SlackWire.call", { attributes: { method } }),
        Effect.annotateLogs({ method, teamId: caller.teamId ?? "" })
      );

    return SlackWire.of({ call });
  })
);
