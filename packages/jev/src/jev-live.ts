import { HttpClient, HttpClientRequest } from "@effect/platform";
import {
  Config,
  Duration,
  Effect,
  Layer,
  Record,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { Jev, type JevDecision, JevError, JevUsage } from "./jev";
import { updateJevHealth } from "./jev-health";
import { keyIdOf, keyPrefixOf } from "./jev-key";
import { observeJevCall } from "./jev-observe";
import type { AnswersOf, Questions } from "./question";

export const JEV_URL = "https://api.typesafe.ai/v1/systemone";
export const DEFAULT_JEV_MODEL = "jev-1.13.0";
export const JEV_TIMEOUT = Duration.seconds(15);
const OVERLOADED_STATUSES = new Set([429, 529]);
const TYPESAFE_HEADER = "x-typesafe-";

const JEV_RETRY = Schedule.exponential("200 millis").pipe(
  Schedule.intersect(Schedule.recurs(4))
);

class JevOverloaded extends Schema.TaggedError<JevOverloaded>()(
  "JevOverloaded",
  { status: Schema.Number }
) {}

export interface JevConfigShape {
  readonly apiKey: Redacted.Redacted<string>;
  readonly model: string;
  readonly retrySchedule: Schedule.Schedule<unknown>;
  readonly timeout: Duration.Duration;
  readonly url: string;
}

export interface JevDefaults {
  readonly model: string;
  readonly modelKey: string;
  readonly timeout: Duration.Duration;
}

const responseSchema = (questions: Questions) =>
  Schema.Struct({
    model: Schema.String,
    answers: Schema.Struct(
      Record.map(questions, (question) => question.answer)
    ),
    usage: JevUsage,
  });

export const makeJev = (config: JevConfigShape) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    yield* Effect.logInfo("jev ready").pipe(
      Effect.annotateLogs({
        key: keyIdOf(config.apiKey),
        model: config.model,
        url: config.url,
      })
    );
    yield* updateJevHealth((status) => ({
      ...status,
      configured: true,
      keyPrefix: keyPrefixOf(config.apiKey),
      model: config.model,
    }));

    const post = (body: unknown) =>
      Effect.gen(function* () {
        const request = yield* HttpClientRequest.post(config.url).pipe(
          HttpClientRequest.bearerToken(Redacted.value(config.apiKey)),
          HttpClientRequest.bodyJson(body)
        );
        const response = yield* http.execute(request);
        const typesafe = Object.fromEntries(
          Object.entries(response.headers).filter(
            (header): header is [string, string] =>
              header[0].startsWith(TYPESAFE_HEADER) &&
              typeof header[1] === "string"
          )
        );
        yield* Effect.annotateCurrentSpan({
          "http.status": response.status,
          ...typesafe,
        });
        if (response.status === 200) {
          return { typesafe, json: yield* response.json };
        }
        yield* Effect.logWarning("jev attempt failed").pipe(
          Effect.annotateLogs({ status: response.status, ...typesafe })
        );
        return yield* OVERLOADED_STATUSES.has(response.status)
          ? new JevOverloaded({ status: response.status })
          : new JevError({ reason: `jev ${response.status}` });
      }).pipe(
        Effect.timeoutFail({
          duration: config.timeout,
          onTimeout: () => new JevError({ reason: "jev timeout" }),
        }),
        Effect.catchTags({
          HttpBodyError: () => new JevError({ reason: "jev body unencodable" }),
          RequestError: () => new JevError({ reason: "jev request failed" }),
          ResponseError: () => new JevError({ reason: "jev response unread" }),
        }),
        Effect.withSpan("Jev.post"),
        Effect.retry({
          schedule: config.retrySchedule,
          while: (error) => error._tag === "JevOverloaded",
        }),
        Effect.catchTag(
          "JevOverloaded",
          ({ status }) => new JevError({ reason: `jev overloaded ${status}` })
        )
      );

    const ask = <Q extends Questions>(questions: Q, input: unknown) =>
      Effect.gen(function* () {
        const { typesafe, json } = yield* post({
          model: config.model,
          state: input,
          questions: Record.map(questions, (question) => question.wire),
        });
        const decoded = yield* Schema.decodeUnknown(responseSchema(questions))(
          json
        ).pipe(
          Effect.mapError(
            () => new JevError({ reason: "jev answer undecodable" })
          )
        );
        const decision: JevDecision<Q> = {
          model: decoded.model,
          answers: decoded.answers as AnswersOf<Q>,
          usage: decoded.usage,
        };
        return { decision, typesafe };
      }).pipe(
        observeJevCall,
        Effect.withSpan("Jev.ask"),
        Effect.annotateLogs({ questions: Object.keys(questions).join(",") })
      );

    return Jev.of({ ask });
  });

export const jevConfig = (defaults: JevDefaults) =>
  Config.all({
    apiKey: Config.redacted("TYPESAFE_API_KEY"),
    model: Config.string(defaults.modelKey).pipe(
      Config.withDefault(defaults.model)
    ),
    url: Config.string("TYPESAFE_API_URL").pipe(Config.withDefault(JEV_URL)),
    timeout: Config.duration("JEV_TIMEOUT").pipe(
      Config.withDefault(defaults.timeout)
    ),
  }).pipe(Config.map((config) => ({ ...config, retrySchedule: JEV_RETRY })));

export const JevLive = Layer.effect(
  Jev,
  Effect.flatMap(
    jevConfig({
      model: DEFAULT_JEV_MODEL,
      modelKey: "JEV_MODEL",
      timeout: JEV_TIMEOUT,
    }),
    makeJev
  )
);
