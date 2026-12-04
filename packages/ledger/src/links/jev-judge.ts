import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import {
  Clock,
  Config,
  Duration,
  Effect,
  Layer,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { JudgeError, type JudgeQuestion, LinkJudge } from "./judge";

export const JEV_URL = "https://api.typesafe.ai/v1/systemone";
export const JEV_MODEL = "jev-1.13.0";
export const JEV_INPUT_USD_PER_MILLION = 0.042;

const JevResponse = Schema.Struct({
  model: Schema.String,
  answers: Schema.Record({
    key: Schema.String,
    value: Schema.Union(
      Schema.Struct({ type: Schema.Literal("noul"), noul: Schema.Number }),
      Schema.Struct({
        type: Schema.Literal("choice"),
        probabilities: Schema.Record({
          key: Schema.String,
          value: Schema.Number,
        }),
      })
    ),
  }),
  usage: Schema.Struct({
    input_tokens: Schema.Int,
    output_tokens: Schema.Int,
  }),
});

class Overloaded extends Schema.TaggedError<Overloaded>()("Overloaded", {
  status: Schema.Number,
}) {}

export interface JevJudgeConfig {
  readonly apiKey: Redacted.Redacted<string>;
  readonly model: string;
  readonly timeout: Duration.Duration;
  readonly url: string;
}

export const flatAnswers = (
  answers: (typeof JevResponse.Type)["answers"]
): Record<string, number> =>
  Object.fromEntries(
    Object.entries(answers).flatMap(([name, answer]) =>
      answer.type === "noul"
        ? [[name, answer.noul]]
        : Object.entries(answer.probabilities).map(([option, p]) => [
            `${name}/${option}`,
            p,
          ])
    )
  );

const wireQuestions = (questions: readonly JudgeQuestion[]) =>
  Object.fromEntries(
    questions.map(({ name, instructions, criteria, type }) => [
      name,
      { type: type ?? "noul", instructions, criteria },
    ])
  );

export const makeJevJudge = (config: JevJudgeConfig) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const post = (body: unknown) =>
      Effect.gen(function* () {
        const request = yield* HttpClientRequest.post(config.url).pipe(
          HttpClientRequest.bearerToken(Redacted.value(config.apiKey)),
          HttpClientRequest.bodyJson(body)
        );
        const response = yield* http.execute(request);
        if (response.status === 429 || response.status === 529) {
          return yield* new Overloaded({ status: response.status });
        }
        if (response.status !== 200) {
          return yield* new JudgeError({ reason: `jev ${response.status}` });
        }
        return yield* response.json;
      }).pipe(
        Effect.timeoutFail({
          duration: config.timeout,
          onTimeout: () => new JudgeError({ reason: "jev timeout" }),
        }),
        Effect.catchTags({
          HttpBodyError: () => new JudgeError({ reason: "jev body" }),
          RequestError: () => new JudgeError({ reason: "jev request" }),
          ResponseError: () => new JudgeError({ reason: "jev response" }),
        }),
        Effect.retry({
          schedule: Schedule.exponential("200 millis").pipe(
            Schedule.intersect(Schedule.recurs(4))
          ),
          while: (error) => error._tag === "Overloaded",
        }),
        Effect.catchTag(
          "Overloaded",
          ({ status }) => new JudgeError({ reason: `jev overloaded ${status}` })
        )
      );

    const decide = (state: unknown, questions: readonly JudgeQuestion[]) =>
      Effect.gen(function* () {
        const start = yield* Clock.currentTimeMillis;
        const raw = yield* post({
          model: config.model,
          state,
          questions: wireQuestions(questions),
        });
        const decoded = yield* Schema.decodeUnknown(JevResponse)(raw).pipe(
          Effect.mapError(() => new JudgeError({ reason: "jev undecodable" }))
        );
        const end = yield* Clock.currentTimeMillis;
        return {
          answers: flatAnswers(decoded.answers),
          model: decoded.model,
          usage: {
            inputTokens: decoded.usage.input_tokens,
            outputTokens: decoded.usage.output_tokens,
          },
          costUsd:
            (decoded.usage.input_tokens * JEV_INPUT_USD_PER_MILLION) /
            1_000_000,
          ms: end - start,
        };
      }).pipe(Effect.withSpan("LinkJudge.jev"));

    return LinkJudge.of({ model: config.model, decide });
  });

export const JevJudgeLive = Layer.effect(
  LinkJudge,
  Effect.flatMap(
    Config.all({
      apiKey: Config.redacted("TYPESAFE_API_KEY"),
      model: Config.string("JEV_MODEL").pipe(Config.withDefault(JEV_MODEL)),
      url: Config.string("TYPESAFE_API_URL").pipe(Config.withDefault(JEV_URL)),
      timeout: Config.duration("JEV_TIMEOUT").pipe(
        Config.withDefault(Duration.seconds(15))
      ),
    }),
    makeJevJudge
  )
).pipe(Layer.provide(FetchHttpClient.layer));
