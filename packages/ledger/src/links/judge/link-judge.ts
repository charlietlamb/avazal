import { Context, type Effect, Layer, Option, Schema } from "effect";

export interface JudgeQuestion {
  readonly criteria: Readonly<Record<string, string>>;
  readonly instructions: string;
  readonly name: string;
}

export interface JudgeDecision {
  readonly answers: Readonly<Record<string, number>>;
  readonly model: string;
}

export class JudgeError extends Schema.TaggedError<JudgeError>()("JudgeError", {
  reason: Schema.String,
}) {}

export class LinkJudge extends Context.Tag("@avazal/ledger/LinkJudge")<
  LinkJudge,
  Option.Option<{
    readonly decide: (
      state: unknown,
      questions: readonly JudgeQuestion[]
    ) => Effect.Effect<JudgeDecision, JudgeError>;
    readonly model: string;
  }>
>() {}

export const NoLinkJudge = Layer.succeed(LinkJudge, Option.none());
