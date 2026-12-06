import type { JevShape } from "@avazal/jev/jev";
import { Question } from "@avazal/jev/question";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import { Effect } from "effect";

const developmentMatch = Question.noul({
  instructions:
    "Does the named candidate's run implement the todo? Match the work described, not merely a shared repository or conversation.",
  criteria: {
    true: "The candidate implements the requested work or explicitly names the exact work key.",
    false:
      "The candidate is unrelated, vague, or there is insufficient evidence.",
  },
});

export const suggestDevelopmentCandidate = (
  jev: JevShape,
  todo: { readonly key: string; readonly title: string },
  candidates: readonly {
    readonly id: string;
    readonly runTitle: string;
    readonly repository: string;
    readonly branch: string;
  }[]
) =>
  Effect.gen(function* () {
    const bounded = candidates.slice(0, 4).map((candidate, index) => ({
      ...candidate,
      name: `candidate_${index + 1}`,
      runTitle: candidate.runTitle.slice(0, 120),
      branch: candidate.branch.slice(0, 120),
    }));
    if (bounded.length === 0) {
      return null;
    }
    const questions = Object.fromEntries(
      bounded.map(({ name }) => [
        name,
        {
          ...developmentMatch,
          wire: {
            ...developmentMatch.wire,
            instructions: `Evaluate only ${name}. ${developmentMatch.wire.instructions}`,
          },
        },
      ])
    );
    const decision = yield* jev
      .ask(questions, {
        todo: { key: todo.key, title: todo.title.slice(0, 160) },
        candidates: bounded,
      })
      .pipe(
        Effect.timeoutOption("4 seconds"),
        Effect.orElseSucceed(() => null)
      );
    if (!decision || decision._tag === "None") {
      return null;
    }
    const matching = bounded.filter(
      ({ name }) =>
        (decision.value.answers[name] ?? 0) >=
        DEFAULT_AMBIENT_POLICY.thresholds.developmentMatch
    );
    return matching.length === 1 ? (matching[0]?.id ?? null) : null;
  }).pipe(Effect.withSpan("Jev.suggestDevelopmentCandidate"));
