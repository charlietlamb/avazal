import { type Context, Effect, Layer } from "effect";
import { Question } from "../../../ai/src/domain/questions";
import type { makeJevMeter } from "./meter";
import { SCENARIO_JEV_MODEL } from "./pricing";
import { makeScenarioJev } from "./scenario-jev";

interface LinkQuestion {
  readonly criteria: { readonly true: string; readonly false: string };
  readonly instructions: string;
  readonly name: string;
}

interface LinkDecision {
  readonly answers: Readonly<Record<string, number>>;
  readonly costUsd: number;
  readonly model: string;
  readonly ms: number;
  readonly usage: {
    readonly inputTokens: number;
    readonly outputTokens: number;
  };
}

interface LinkJudgeShape<E> {
  readonly decide: (
    state: unknown,
    questions: readonly LinkQuestion[]
  ) => Effect.Effect<LinkDecision, E>;
  readonly model: string;
}

interface LinkJudgeBindings<I, E> {
  readonly JudgeError: new (fields: { readonly reason: string }) => E;
  readonly LinkJudge: Context.Tag<I, LinkJudgeShape<E>>;
}

const identityQuestion = /^candidate_\d+$/u;

const stageOf = (questions: readonly LinkQuestion[]) =>
  questions.every(({ name }) => identityQuestion.test(name))
    ? "identity"
    : "link";

export const scenarioLinkJudgeLayer = <I, E>(
  meter: Effect.Effect.Success<ReturnType<typeof makeJevMeter>>,
  { LinkJudge, JudgeError }: LinkJudgeBindings<I, E>,
  orgId: string
) =>
  Layer.effect(
    LinkJudge,
    Effect.map(
      makeScenarioJev(meter, orgId),
      (jev): LinkJudgeShape<E> => ({
        model: SCENARIO_JEV_MODEL,
        decide: (state, questions) =>
          Effect.suspend(() => {
            if (questions.length === 0) {
              return Effect.fail(new JudgeError({ reason: "no questions" }));
            }
            const named = Object.fromEntries(
              questions.map(({ name, instructions, criteria }) => [
                name,
                Question.noul({ instructions, criteria }),
              ])
            );
            return jev
              .decide(stageOf(questions), state, named)
              .pipe(
                Effect.mapError(
                  (error) => new JudgeError({ reason: error.reason })
                )
              );
          }).pipe(Effect.withSpan("ScenarioLinkJudge.decide")),
      })
    )
  );
