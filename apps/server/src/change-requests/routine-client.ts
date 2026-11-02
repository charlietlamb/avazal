import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Context,
  Data,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import {
  ChangeRequestsConfig,
  type RoutineCredentials,
} from "./change-requests-config";

const ANTHROPIC_VERSION = "2026-10-21";
const FIRE_TIMEOUT = Duration.seconds(10);
const DEFAULT_RETRY_AFTER_SECONDS = 60;

export class RoutineBusy extends Data.TaggedError("RoutineBusy")<{
  readonly retryAfterSeconds: number;
}> {}

export class RoutineUnavailable extends Data.TaggedError("RoutineUnavailable")<{
  readonly reason: string;
}> {}

interface RoutineSession {
  readonly sessionUrl: string;
}

export interface RoutineClientShape {
  readonly configured: boolean;
  readonly fire: (
    text: string
  ) => Effect.Effect<RoutineSession, RoutineBusy | RoutineUnavailable>;
}

export class RoutineClient extends Context.Tag("@avazal/server/RoutineClient")<
  RoutineClient,
  RoutineClientShape
>() {}

const FireResponse = Schema.Struct({ claude_code_session_url: Schema.String });

export const retryAfterSeconds = (header: string | undefined) => {
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds)
    : DEFAULT_RETRY_AFTER_SECONDS;
};

const unavailable = (reason: string) =>
  Effect.fail(new RoutineUnavailable({ reason }));

const notConfigured = RoutineClient.of({
  configured: false,
  fire: () => unavailable("not configured"),
});

const firing = (
  http: HttpClient.HttpClient,
  apiUrl: string,
  routine: RoutineCredentials
) =>
  RoutineClient.of({
    configured: true,
    fire: (text) =>
      Effect.gen(function* () {
        const response = yield* http.execute(
          HttpClientRequest.post(
            `${apiUrl}/v1/claude_code/routines/${routine.id}/fire`
          ).pipe(
            HttpClientRequest.bearerToken(Redacted.value(routine.token)),
            HttpClientRequest.setHeader("anthropic-version", ANTHROPIC_VERSION),
            HttpClientRequest.bodyUnsafeJson({ text })
          )
        );
        if (response.status === 429) {
          return yield* new RoutineBusy({
            retryAfterSeconds: retryAfterSeconds(
              response.headers["retry-after"]
            ),
          });
        }
        if (response.status !== 200) {
          return yield* new RoutineUnavailable({
            reason: `status ${response.status}`,
          });
        }
        const body =
          yield* HttpClientResponse.schemaBodyJson(FireResponse)(response);
        return { sessionUrl: body.claude_code_session_url };
      }).pipe(
        Effect.scoped,
        Effect.timeoutFail({
          duration: FIRE_TIMEOUT,
          onTimeout: () => new RoutineUnavailable({ reason: "timeout" }),
        }),
        Effect.catchTags({
          RequestError: (error) => unavailable(error._tag),
          ResponseError: (error) => unavailable(error._tag),
          ParseError: (error) => unavailable(error._tag),
        }),
        Effect.tapErrorTag("RoutineUnavailable", (error) =>
          Effect.logWarning("change request routine unavailable").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        ),
        Effect.withSpan("RoutineClient.fire")
      ),
  });

export const RoutineClientLive = Layer.effect(
  RoutineClient,
  Effect.gen(function* () {
    const config = yield* ChangeRequestsConfig;
    const http = yield* HttpClient.HttpClient;
    return Option.match(config.routine, {
      onNone: () => notConfigured,
      onSome: (routine) => firing(http, config.apiUrl, routine),
    });
  })
);
