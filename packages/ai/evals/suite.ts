import type { Effect } from "effect";

export type SuiteScore = Readonly<Record<string, number>>;

export interface SuiteResult<Case, Outcome> {
  readonly case: Case;
  readonly outcome: Outcome;
}

export interface EvalSuite<Case, Outcome, E = never, R = never> {
  readonly cases: Effect.Effect<readonly Case[], E, R>;
  readonly gate: (score: SuiteScore) => boolean;
  readonly name: string;
  readonly run: (input: Case) => Effect.Effect<Outcome, E, R>;
  readonly score: (
    results: readonly SuiteResult<Case, Outcome>[]
  ) => SuiteScore;
}
