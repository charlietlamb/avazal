import { Option, Record, Schema } from "effect";

const JevRequest = Schema.Struct({
  model: Schema.String,
  questions: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
  state: Schema.Unknown,
});
export type JevRequest = typeof JevRequest.Type;

export const decodeJevRequest = Schema.decodeOption(
  Schema.parseJson(JevRequest)
);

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
