import {
  type ChatProviderError,
  OutcomeUnknown,
} from "@avazal/chat/domain/errors";
import { backgroundReads } from "@avazal/chat/ports/read-priority";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  AuthRevoked,
  ProviderNotVisible,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { retryAfter, transientBackoff } from "@avazal/schema/providers/retry";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import {
  Clock,
  Context,
  Duration,
  Effect,
  FiberRef,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { SlackConfig } from "../config";
import { Envelope } from "../schemas/responses";
import {
  SLACK_AUTH_ERRORS,
  SLACK_NOT_VISIBLE_ERRORS,
  SLACK_TRANSIENT_ERRORS,
} from "./error-codes";
import { tallied } from "./slack-tally";
import { budgetOf, retriesSafely, type SlackMethod, verbOf } from "./tiers";

export const SLACK_PROVIDER_ID = "slack";

export class SlackApiError extends Schema.TaggedError<SlackApiError>()(
  "SlackApiError",
  { method: Schema.String, error: Schema.String }
) {
  override get message() {
    return `${this.method} ${this.error}`;
  }
}

export type WireError =
  | RateLimited
  | AuthRevoked
  | Transient
  | SlackApiError
  | OutcomeUnknown;

export type Params = Readonly<
  Record<string, string | number | boolean | undefined>
>;

export type SessionCall<E> = <A, I>(
  method: SlackMethod,
  params: Params,
  schema: Schema.Schema<A, I>
) => Effect.Effect<{ readonly result: A; readonly self: ExternalId }, E>;

export interface Caller {
  readonly teamId: string | null;
  readonly token: Redacted.Redacted;
}

const UNDECODABLE_RESPONSE = "undecodable_response";
const RATE_LIMITED_ERROR = "ratelimited";

export const REQUEST_TIMEOUT = Duration.seconds(30);
const MAX_BUDGET_WAIT = Duration.seconds(10);
export const budgetWait = FiberRef.unsafeMake(MAX_BUDGET_WAIT);
const RATE_LIMIT_FALLBACK = Duration.seconds(30);
const RATE_LIMIT_RETRIES = 2;
const TRANSIENT_RETRIES = 3;
const BACKGROUND_RETRIES = 20;
const BACKGROUND_PATIENCE = Duration.minutes(1);

const decodeEnvelope = Schema.decodeUnknownOption(Schema.parseJson(Envelope));

export const formBody = (params: Params) =>
  new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]]
    )
  ).toString();

const failureOf = (method: string, error: string): WireError => {
  if (SLACK_AUTH_ERRORS.has(error)) {
    return new AuthRevoked();
  }
  if (SLACK_TRANSIENT_ERRORS.has(error)) {
    return new Transient({ reason: `slack ${method} ${error}` });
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

export const lookupError = (
  error: WireError
): ChatProviderError | ProviderNotVisible =>
  error._tag === "SlackApiError" && SLACK_NOT_VISIBLE_ERRORS.has(error.error)
    ? new ProviderNotVisible({ reason: `slack ${error.method} ${error.error}` })
    : readError(error);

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

const BACKGROUND_RETRY = Schedule.identity<WireError>().pipe(
  Schedule.addDelay((error) =>
    error._tag === "RateLimited" ? error.retryAfter : Duration.zero
  ),
  Schedule.intersect(Schedule.recurs(BACKGROUND_RETRIES)),
  Schedule.upTo(BACKGROUND_PATIENCE)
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

const traceReservedWait = (wait: Duration.Duration) =>
  Effect.currentSpan.pipe(
    Effect.flatMap((span) =>
      Effect.sync(() => {
        const key = "budget.reserved_wait_ms";
        const recorded = span.attributes.get(key);
        span.attribute(
          key,
          (typeof recorded === "number" ? recorded : 0) +
            Duration.toMillis(wait)
        );
      })
    ),
    Effect.ignore
  );

export const SlackWireLive = Layer.effect(
  SlackWire,
  Effect.gen(function* () {
    const config = yield* SlackConfig;
    const http = yield* HttpClient.HttpClient;
    const budgets = yield* RateBudgets;

    const reserve = (
      method: SlackMethod,
      teamId: string | null,
      maxWait: Duration.Duration,
      background: boolean
    ) => {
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
          background ? Duration.zero : maxWait,
          background ? 1 : budget.burst
        )
        .pipe(
          Effect.flatMap((wait) =>
            method === "files.info"
              ? traceReservedWait(wait).pipe(
                  Effect.zipRight(Effect.sleep(wait))
                )
              : Effect.sleep(wait)
          )
        );
    };

    const penalize = (
      method: SlackMethod,
      teamId: string | null,
      wait: Duration.Duration
    ) => {
      if (teamId === null) {
        return Effect.void;
      }
      const budget = budgetOf(method, config.appListed);
      const allowance = (budget.burst - 1) * Duration.toMillis(budget.interval);
      return Effect.flatMap(Clock.currentTimeMillis, (now) =>
        budgets.penalize(
          {
            provider: SLACK_PROVIDER_ID,
            workspaceExternalId: teamId,
            bucket: budget.bucket,
          },
          new Date(now + Duration.toMillis(wait) + allowance)
        )
      );
    };

    const requestOf = (
      method: SlackMethod,
      params: Params,
      multipart: FormData | undefined
    ) => {
      const url = `${config.apiUrl}/${method}`;
      if (verbOf(method) === "GET") {
        return HttpClientRequest.get(`${url}?${formBody(params)}`);
      }
      return HttpClientRequest.post(url).pipe(
        multipart === undefined
          ? HttpClientRequest.bodyText(
              formBody(params),
              "application/x-www-form-urlencoded"
            )
          : HttpClientRequest.bodyFormData(multipart)
      );
    };

    const exchange = (
      method: SlackMethod,
      request: HttpClientRequest.HttpClientRequest
    ) =>
      http.execute(request).pipe(
        Effect.mapError(
          () => new Transient({ reason: `slack ${method} unreachable` })
        ),
        Effect.flatMap((response) =>
          response.status === 429
            ? Effect.succeed({ response, body: "" })
            : response.text.pipe(
                Effect.mapError(
                  () => new Transient({ reason: "slack body unread" })
                ),
                Effect.map((body) => ({ response, body }))
              )
        ),
        Effect.timeoutFail({
          duration: REQUEST_TIMEOUT,
          onTimeout: () =>
            new Transient({ reason: `slack ${method} timed out` }),
        })
      );

    const once = <A, I>(
      method: SlackMethod,
      params: Params,
      schema: Schema.Schema<A, I>,
      caller: Caller,
      maxWait: Duration.Duration,
      background: boolean,
      multipart?: FormData
    ): Effect.Effect<A, WireError> =>
      Effect.gen(function* () {
        yield* reserve(method, caller.teamId, maxWait, background);
        const request = requestOf(method, params, multipart).pipe(
          HttpClientRequest.bearerToken(Redacted.value(caller.token))
        );
        const { response, body } = yield* exchange(method, request);
        const rateLimited = Effect.gen(function* () {
          const wait = yield* retryAfter(
            response.headers["retry-after"],
            RATE_LIMIT_FALLBACK
          );
          yield* penalize(method, caller.teamId, wait);
          return yield* new RateLimited({ retryAfter: wait });
        });
        if (response.status === 429) {
          return yield* rateLimited;
        }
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
        if (envelope.value.error === RATE_LIMITED_ERROR) {
          return yield* rateLimited;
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
      Effect.flatMap(
        Effect.zip(FiberRef.get(budgetWait), FiberRef.get(backgroundReads)),
        ([maxWait, background]) =>
          once(
            method,
            params,
            schema,
            caller,
            maxWait,
            background,
            multipart
          ).pipe(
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
              schedule: background ? BACKGROUND_RETRY : rateLimitRetry(caller),
              while: (error) =>
                error._tag === "RateLimited" &&
                Duration.lessThanOrEqualTo(error.retryAfter, maxWait),
            })
          )
      ).pipe(
        tallied,
        Effect.withSpan("SlackWire.call", { attributes: { method } }),
        Effect.annotateLogs({ method, teamId: caller.teamId ?? "" })
      );

    return SlackWire.of({ call });
  })
);
