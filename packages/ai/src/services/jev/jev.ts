import { HttpClient, HttpClientRequest } from "@effect/platform";
import {
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Record,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import type { Question } from "../../domain/questions";

export const JEV_URL = "https://api.typesafe.ai/v1/systemone";
export const DEFAULT_JEV_MODEL = "jev-1.13.0";
const JEV_INPUT_USD_PER_MILLION_TOKENS = 0.042;
const OVERLOADED_STATUSES = new Set([429, 529]);

export class JevError extends Schema.TaggedError<JevError>()("JevError", {
  reason: Schema.String,
}) {}

class JevOverloaded extends Schema.TaggedError<JevOverloaded>()(
  "JevOverloaded",
  { status: Schema.Number }
) {}

export const JevUsage = Schema.Struct({
  input_tokens: Schema.Int,
  output_tokens: Schema.Int,
});
export type JevUsage = typeof JevUsage.Type;

export const jevCostUsd = (usage: JevUsage) =>
  (usage.input_tokens * JEV_INPUT_USD_PER_MILLION_TOKENS) / 1_000_000;

interface AnyQuestion {
  readonly answer: Schema.Schema.AnyNoContext;
  readonly wire: Question<unknown, unknown>["wire"];
}

export type Questions = Readonly<Record<string, AnyQuestion>>;

export type AnswersOf<Q extends Questions> = {
  readonly [K in keyof Q]: Schema.Schema.Type<Q[K]["answer"]>;
};

export interface JevDecision<Q extends Questions> {
  readonly answers: AnswersOf<Q>;
  readonly model: string;
  readonly usage: JevUsage;
}

export interface JevShape {
  readonly decide: <Q extends Questions>(
    state: unknown,
    questions: Q
  ) => Effect.Effect<JevDecision<Q>, JevError>;
}

export class Jev extends Context.Tag("@avazal/ai/Jev")<Jev, JevShape>() {}

export interface JevConfigShape {
  readonly apiKey: Redacted.Redacted<string>;
  readonly model: string;
  readonly retrySchedule: Schedule.Schedule<unknown>;
  readonly timeout: Duration.Duration;
  readonly url: string;
}

export const JEV_TIMEOUT = Duration.seconds(15);

const JEV_RETRY = Schedule.exponential("200 millis").pipe(
  Schedule.intersect(Schedule.recurs(4))
);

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

    const post = (body: unknown) =>
      Effect.gen(function* () {
        const request = yield* HttpClientRequest.post(config.url).pipe(
          HttpClientRequest.bearerToken(Redacted.value(config.apiKey)),
          HttpClientRequest.bodyJson(body)
        );
        const response = yield* http.execute(request);
        if (OVERLOADED_STATUSES.has(response.status)) {
          return yield* new JevOverloaded({ status: response.status });
        }
        if (response.status !== 200) {
          return yield* new JevError({ reason: `jev ${response.status}` });
        }
        return yield* response.json;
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
        Effect.retry({
          schedule: config.retrySchedule,
          while: (error) => error._tag === "JevOverloaded",
        }),
        Effect.catchTag(
          "JevOverloaded",
          ({ status }) => new JevError({ reason: `jev overloaded ${status}` })
        )
      );

    const decide = <Q extends Questions>(state: unknown, questions: Q) =>
      Effect.gen(function* () {
        const raw = yield* post({
          model: config.model,
          state,
          questions: Record.map(questions, (question) => question.wire),
        });
        const decoded = yield* Schema.decodeUnknown(responseSchema(questions))(
          raw
        ).pipe(
          Effect.mapError(
            () => new JevError({ reason: "jev answer undecodable" })
          )
        );
        return {
          model: decoded.model,
          answers: decoded.answers as AnswersOf<Q>,
          usage: decoded.usage,
        } satisfies JevDecision<Q>;
      }).pipe(
        Effect.withSpan("Jev.decide"),
        Effect.annotateLogs({ questions: Object.keys(questions).join(",") })
      );

    return Jev.of({ decide });
  });

const JevConfig = Config.all({
  apiKey: Config.redacted("TYPESAFE_API_KEY"),
  model: Config.string("JEV_MODEL").pipe(Config.withDefault(DEFAULT_JEV_MODEL)),
  url: Config.string("TYPESAFE_API_URL").pipe(Config.withDefault(JEV_URL)),
  timeout: Config.duration("JEV_TIMEOUT").pipe(Config.withDefault(JEV_TIMEOUT)),
});

export const JevLive = Layer.effect(
  Jev,
  Effect.flatMap(JevConfig, (config) =>
    makeJev({ ...config, retrySchedule: JEV_RETRY })
  )
);
