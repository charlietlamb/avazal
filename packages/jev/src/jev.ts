import { Context, type Effect, Schema } from "effect";
import type { AnswersOf, Questions } from "./question";

const INPUT_USD_PER_MILLION_TOKENS = 0.042;

export class JevError extends Schema.TaggedError<JevError>()("JevError", {
  reason: Schema.String,
}) {}

export const JevUsage = Schema.Struct({
  input_tokens: Schema.Int,
  output_tokens: Schema.Int,
});
export type JevUsage = typeof JevUsage.Type;

export const jevCostUsd = (usage: JevUsage) =>
  (usage.input_tokens * INPUT_USD_PER_MILLION_TOKENS) / 1_000_000;

export interface JevDecision<Q extends Questions> {
  readonly answers: AnswersOf<Q>;
  readonly model: string;
  readonly usage: JevUsage;
}

export interface JevShape {
  readonly ask: <Q extends Questions>(
    questions: Q,
    input: unknown
  ) => Effect.Effect<JevDecision<Q>, JevError>;
}

export class Jev extends Context.Tag("@avazal/jev/Jev")<Jev, JevShape>() {}
