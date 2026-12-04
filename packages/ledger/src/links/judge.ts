import { Context, type Effect, Schema } from "effect";

export interface JudgeQuestion {
  readonly criteria: Readonly<Record<string, string>>;
  readonly instructions: string;
  readonly name: string;
  readonly type?: "choice";
}

export interface JudgeUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface JudgeDecision {
  readonly answers: Readonly<Record<string, number>>;
  readonly cached?: boolean;
  readonly costUsd: number;
  readonly model: string;
  readonly ms: number;
  readonly usage: JudgeUsage;
}

export class JudgeError extends Schema.TaggedError<JudgeError>()("JudgeError", {
  reason: Schema.String,
}) {}

export interface LinkJudgeShape {
  readonly decide: (
    state: unknown,
    questions: readonly JudgeQuestion[]
  ) => Effect.Effect<JudgeDecision, JudgeError>;
  readonly model: string;
}

export class LinkJudge extends Context.Tag("@avazal/ledger/LinkJudge")<
  LinkJudge,
  LinkJudgeShape
>() {}
