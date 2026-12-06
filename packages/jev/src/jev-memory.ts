import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Duration,
  Effect,
  Layer,
  Option,
  Record,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import { Jev } from "./jev";
import { JEV_TIMEOUT, JEV_URL, makeJev } from "./jev-live";

const JevRequest = Schema.Struct({
  model: Schema.String,
  questions: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
  state: Schema.Unknown,
});
export type JevRequest = typeof JevRequest.Type;

const decodeRequest = Schema.decodeOption(Schema.parseJson(JevRequest));

type MemoryAnswer = number | Readonly<Record<string, number>>;

export type JevAnswers = (
  request: JevRequest
) => Readonly<Record<string, MemoryAnswer>>;

const QuestionWire = Schema.Union(
  Schema.Struct({ type: Schema.Literal("noul") }),
  Schema.Struct({
    type: Schema.Literal("choice"),
    criteria: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
  })
);

const decodeWire = Schema.decodeUnknownOption(QuestionWire);

const noulAnswer = (given: MemoryAnswer | undefined) => ({
  type: "noul",
  noul: typeof given === "number" ? given : 0,
});

const choiceAnswer = (
  options: readonly string[],
  given: Readonly<Record<string, number>> | undefined
) => {
  const last = options.at(-1) ?? "";
  const probabilities: Record<string, number> = Object.fromEntries(
    options.map((option) => [
      option,
      given ? (given[option] ?? 0) : Number(option === last),
    ])
  );
  const choice = options.reduce(
    (best, option) =>
      (probabilities[option] ?? 0) > (probabilities[best] ?? 0) ? option : best,
    last
  );
  return {
    type: "choice",
    choice,
    probabilities,
    confidence: probabilities[choice] ?? 0,
  };
};

const wireAnswer = (wire: unknown, given: MemoryAnswer | undefined) =>
  Option.match(decodeWire(wire), {
    onNone: () => noulAnswer(given),
    onSome: (question) =>
      question.type === "choice"
        ? choiceAnswer(
            Object.keys(question.criteria),
            typeof given === "number" ? undefined : given
          )
        : noulAnswer(given),
  });

export const JEV_MEMORY_MODEL = "jev-memory";

export const jevReply = (answer: JevAnswers, request: JevRequest) => {
  const given = answer(request);
  return {
    model: JEV_MEMORY_MODEL,
    answers: Record.map(request.questions, (wire, key) =>
      wireAnswer(wire, given[key])
    ),
    usage: {
      input_tokens: Math.ceil(JSON.stringify(request.state).length / 4),
      output_tokens: 0,
    },
  };
};

const requestBody = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? Option.getOrUndefined(
        decodeRequest(new TextDecoder().decode(request.body.body))
      )
    : undefined;

const respond = (
  request: HttpClientRequest.HttpClientRequest,
  status: number,
  body: unknown
) =>
  HttpClientResponse.fromWeb(
    request,
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    })
  );

export const makeJevMemory = (
  answer: JevAnswers,
  latency: Duration.DurationInput = Duration.zero
) => {
  const calls: JevRequest[] = [];
  const statuses: number[] = [];
  let overloaded = 0;

  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      const body = requestBody(request);
      if (overloaded > 0) {
        overloaded -= 1;
        statuses.push(429);
        return respond(request, 429, {});
      }
      if (!body) {
        statuses.push(400);
        return respond(request, 400, {});
      }
      calls.push(body);
      statuses.push(200);
      return respond(request, 200, jevReply(answer, body));
    }).pipe(Effect.delay(latency))
  );

  const layer = Layer.effect(
    Jev,
    makeJev({
      apiKey: Redacted.make("jev-memory"),
      model: JEV_MEMORY_MODEL,
      retrySchedule: Schedule.recurs(4),
      timeout: JEV_TIMEOUT,
      url: JEV_URL,
    })
  ).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)));

  return {
    layer,
    calls: () => [...calls],
    statuses: () => [...statuses],
    overloadNext: (count: number) => {
      overloaded = count;
    },
    reset: () => {
      calls.length = 0;
      statuses.length = 0;
      overloaded = 0;
    },
  };
};
