import { Clock, Effect } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../src/links/judge";
import type { LinkInput } from "../../../src/links/link-input";
import { contextInput } from "../approaches/context/context-input";
import { decideContext } from "../approaches/context/decide-context";
import type { Mode } from "../approaches/context/shortlist";
import type { AsOfView } from "../arena/contract";
import { type SyntheticGold, scoreSynthetic } from "./synthetic-score";

interface Trial {
  readonly family: string;
  readonly focal: LinkInput;
  readonly gold: SyntheticGold;
  readonly view: AsOfView;
}

export const syntheticTrial = (
  trials: readonly Trial[],
  mode: Mode,
  repeat: number,
  dry: boolean
) =>
  Effect.gen(function* () {
    const judge = yield* LinkJudge;
    const rows = yield* Effect.forEach(
      trials,
      ({ family, focal, gold, view }) =>
        Effect.gen(function* () {
          const calls: JudgeDecision[] = [];
          const start = yield* Clock.currentTimeMillis;
          const decisions = yield* decideContext(
            mode,
            focal,
            contextInput(view),
            (state, questions) =>
              judge
                .decide(
                  state,
                  questions.map((question) => ({
                    ...question,
                    benchCacheScope: `synthetic-context:v1:${mode}:${repeat}:${focal.id}`,
                  }))
                )
                .pipe(Effect.tap((call) => Effect.sync(() => calls.push(call))))
          );
          const end = yield* Clock.currentTimeMillis;
          let freshUsd = 0;
          let cached = 0;
          let inputTokens = 0;
          let outputTokens = 0;
          for (const call of calls) {
            if (call.cached) {
              cached++;
            } else {
              freshUsd += call.costUsd;
            }
            inputTokens += call.usage.inputTokens;
            outputTokens += call.usage.outputTokens;
          }
          return {
            subject: focal.subject,
            family,
            gold,
            decisions,
            calls: calls.length,
            cached,
            freshUsd,
            inputTokens,
            outputTokens,
            ms: end - start,
          };
        }),
      { concurrency: dry ? 1 : 8 }
    );
    return {
      corpus: "synthetic-context-v1",
      split: "dev",
      dry,
      mode,
      repeat,
      model: judge.model,
      score: scoreSynthetic(rows),
      families: Object.fromEntries(
        [...Map.groupBy(rows, ({ family }) => family)].map(
          ([family, group]) => [family, scoreSynthetic(group)]
        )
      ),
      rows,
    };
  }).pipe(Effect.withSpan("SyntheticContext.trial"));
