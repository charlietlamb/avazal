import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import {
  Config,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { JudgeError, type JudgeQuestion, LinkJudge } from "./link-judge";

const JEV_URL = "https://api.typesafe.ai/v1/systemone";
const JEV_MODEL = "jev-1.14.0";

const JevResponse = Schema.Struct({
  model: Schema.String,
  answers: Schema.Record({
    key: Schema.String,
    value: Schema.Struct({ type: Schema.String, noul: Schema.Number }),
  }),
});

class Overloaded extends Schema.TaggedError<Overloaded>()("Overloaded", {
  status: Schema.Number,
}) {}

interface JevConfig {
  readonly apiKey: Redacted.Redacted<string>;
  readonly model: string;
  readonly timeout: Duration.Duration;
  readonly url: string;
}

const wireQuestions = (questions: readonly JudgeQuestion[]) =>
  Object.fromEntries(
    questions.map(({ name, instructions, criteria }) => [
      name,
      { type: "noul", instructions, criteria },
    ])
  );

const makeJevJudge = (config: JevConfig) =>
  Effect.map(HttpClient.HttpClient, (http) => {
    const post = (body: unknown) =>
      Effect.gen(function* () {
        const request = yield* HttpClientRequest.post(config.url).pipe(
          HttpClientRequest.bearerToken(Redacted.value(config.apiKey)),
          HttpClientRequest.bodyJson(body)
        );
        const response = yield* http.execute(request);
        if (response.status === 429 || response.status >= 500) {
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
          schedule: Schedule.exponential("500 millis").pipe(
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
      post({
        model: config.model,
        state,
        questions: wireQuestions(questions),
      }).pipe(
        Effect.flatMap(Schema.decodeUnknown(JevResponse)),
        Effect.mapError((error) =>
          error._tag === "JudgeError"
            ? error
            : new JudgeError({ reason: "jev undecodable" })
        ),
        Effect.map((decoded) => ({
          model: decoded.model,
          answers: Object.fromEntries(
            Object.entries(decoded.answers).map(([name, answer]) => [
              name,
              answer.noul,
            ])
          ),
        })),
        Effect.withSpan("LinkJudge.decide")
      );

    return { model: config.model, decide };
  });

export const JevJudgeLive = Layer.effect(
  LinkJudge,
  Effect.gen(function* () {
    const key = yield* Config.option(Config.redacted("TYPESAFE_API_KEY"));
    if (Option.isNone(key)) {
      yield* Effect.logInfo("ledger judge off");
      return Option.none();
    }
    const config = yield* Config.all({
      model: Config.string("LEDGER_JEV_MODEL").pipe(
        Config.withDefault(JEV_MODEL)
      ),
      url: Config.string("TYPESAFE_API_URL").pipe(Config.withDefault(JEV_URL)),
      timeout: Config.duration("JEV_TIMEOUT").pipe(
        Config.withDefault(Duration.seconds(30))
      ),
    });
    return Option.some(yield* makeJevJudge({ ...config, apiKey: key.value }));
  })
).pipe(Layer.provide(FetchHttpClient.layer));
