import { Duration, Effect } from "effect";
import { LinkJudge } from "../../../../src/links/judge";
import type { Arena } from "../../arena/tiers";
import { casesOf } from "./cases";
import { indexFor } from "./embeddings";
import { repeatState, repeats, withReceipt } from "./meter";
import { summarize } from "./metrics";
import { rerank, rerankDepths } from "./rerank";
import { rewriteFromThread } from "./rewrite";
import {
  choicePoolDepth,
  comparison,
  embeddingTexts,
  shortlist,
  variants,
} from "./shortlist";

const run = ({ world, focals }: Arena) =>
  Effect.gen(function* () {
    const cases = casesOf(world, focals);
    const { vectors } = yield* indexFor(
      "small",
      cases.flatMap(({ snapshot }) => embeddingTexts(snapshot))
    );
    const jev = yield* LinkJudge;
    const baseline = cases.map((query) => {
      const start = performance.now();
      const targets = shortlist(
        query.snapshot,
        variants.dense,
        { ...comparison, k: choicePoolDepth },
        vectors
      );
      return { query, targets, ms: performance.now() - start };
    });
    const reports = yield* Effect.forEach(
      repeats.flatMap((repeat) =>
        [...rerankDepths, "rewrite" as const].map((depth) => ({
          repeat,
          depth,
        }))
      ),
      ({ repeat, depth }) =>
        Effect.gen(function* () {
          const rows = yield* Effect.forEach(
            baseline,
            (row) =>
              Effect.gen(function* () {
                const ask = (
                  state: unknown,
                  questions: Parameters<typeof jev.decide>[1]
                ) =>
                  jev
                    .decide(repeatState(state, repeat), questions)
                    .pipe(Effect.map(({ answers }) => answers));
                const ranked =
                  depth === "rewrite"
                    ? rewriteFromThread(row.query.snapshot, ask).pipe(
                        Effect.map((rewrite) =>
                          shortlist(
                            row.query.snapshot,
                            variants.dense,
                            { ...comparison, k: choicePoolDepth },
                            vectors,
                            undefined,
                            rewrite
                          )
                        )
                      )
                    : rerank(row.query.snapshot, row.targets, depth, ask);
                const [duration, outcome] = yield* ranked.pipe(
                  Effect.either,
                  Effect.timed
                );
                return {
                  ...row,
                  targets:
                    outcome._tag === "Right" ? outcome.right : row.targets,
                  ms: row.ms + Duration.toMillis(duration),
                  failure:
                    outcome._tag === "Left" ? outcome.left.reason : undefined,
                };
              }),
            { concurrency: 6 }
          );
          return {
            repeat,
            depth,
            poolsOver10: baseline.filter(({ targets }) => targets.length > 10)
              .length,
            poolsOver20: baseline.filter(({ targets }) => targets.length > 20)
              .length,
            failures: rows.flatMap(({ failure, query }) =>
              failure ? [{ id: query.snapshot.focal.id, failure }] : []
            ),
            changed: rows.filter(({ targets }, i) =>
              targets.some((target, j) => target !== baseline[i]?.targets[j])
            ).length,
            ...summarize(rows),
          };
        })
    );
    return { baseline: summarize(baseline), reports };
  }).pipe(Effect.withSpan("Retrieval.runRerank"));

export const runRerank = (arena: Arena) =>
  Effect.runPromise(withReceipt(run(arena)));
