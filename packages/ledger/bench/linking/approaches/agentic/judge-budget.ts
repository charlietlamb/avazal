import { Effect } from "effect";
import { JEV_INPUT_USD_PER_MILLION } from "../../../../src/links/jev-judge";
import { JudgeError, type LinkJudgeShape } from "../../../../src/links/judge";

const maxCalls = 4;
const maxEstimatedUsd = 0.002;

export const budgetJudge = (decide: LinkJudgeShape["decide"]) => {
  let calls = 0;
  let committed = 0;

  const bounded: LinkJudgeShape["decide"] = (state, questions) =>
    Effect.suspend(() => {
      const bytes = Buffer.byteLength(JSON.stringify({ state, questions }));
      const estimate = ((bytes + 1024) * JEV_INPUT_USD_PER_MILLION) / 1_000_000;
      if (calls >= maxCalls || committed + estimate > maxEstimatedUsd) {
        return Effect.fail(new JudgeError({ reason: "agentic focal budget" }));
      }
      calls += 1;
      committed += estimate;
      return decide(state, questions).pipe(
        Effect.tap(({ costUsd }) =>
          Effect.sync(() => {
            committed += Math.max(0, costUsd - estimate);
          })
        )
      );
    });

  return bounded;
};
