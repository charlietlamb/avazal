import { Schema } from "effect";
import { Probability } from "./probability";

type Wording = string | Readonly<Record<string, string>>;

export interface NoulSpec {
  readonly criteria: { readonly true: Wording; readonly false: Wording };
  readonly instructions: Wording;
}

interface ChoiceSpec<K extends string> {
  readonly criteria: Readonly<Record<K, string>>;
  readonly instructions: Wording;
}

type QuestionWire =
  | (NoulSpec & { readonly type: "noul" })
  | (ChoiceSpec<string> & { readonly type: "choice" });

export interface Question<A, I> {
  readonly answer: Schema.Schema<A, I>;
  readonly wire: QuestionWire;
}

interface AnyQuestion {
  readonly answer: Schema.Schema.AnyNoContext;
  readonly wire: QuestionWire;
}

export type Questions = Readonly<Record<string, AnyQuestion>>;

export type AnswersOf<Q extends Questions> = {
  readonly [K in keyof Q]: Schema.Schema.Type<Q[K]["answer"]>;
};

const NoulAnswer = Schema.Struct({
  type: Schema.Literal("noul"),
  noul: Schema.Number,
});

const noulProbability = Schema.transform(NoulAnswer, Probability, {
  strict: true,
  decode: ({ noul }) => noul,
  encode: (noul) => ({ type: "noul" as const, noul }),
});

const choiceAnswer = <K extends string>(options: readonly [K, ...K[]]) => {
  const Option = Schema.Literal(...options);
  return Schema.Struct({
    type: Schema.Literal("choice"),
    choice: Option,
    probabilities: Schema.Record({ key: Option, value: Probability }),
  });
};

const optionsOf = <K extends string>(criteria: Readonly<Record<K, string>>) =>
  Object.keys(criteria) as unknown as readonly [K, ...K[]];

export const Question = {
  noul: (spec: NoulSpec): Question<Probability, typeof NoulAnswer.Encoded> => ({
    wire: { type: "noul", ...spec },
    answer: noulProbability,
  }),
  choice: <K extends string>(spec: ChoiceSpec<K>) => ({
    wire: { type: "choice" as const, ...spec },
    answer: choiceAnswer(optionsOf(spec.criteria)),
  }),
};
