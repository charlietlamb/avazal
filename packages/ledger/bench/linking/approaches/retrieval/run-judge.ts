import { Effect } from "effect";
import { baselineDecisions } from "../../arena/baseline";
import { memoEmbedder } from "../../arena/embedder";
import type { Arena } from "../../arena/tiers";
import { judgeVariants } from "./arena-approach";
import { casesOf } from "./cases";
import { indexFor } from "./embeddings";
import { type ArenaScorer, judgeMatrix } from "./judge-matrix";
import { withReceipt } from "./meter";
import { embeddingTexts } from "./shortlist";

const run = (arena: Arena, score: ArenaScorer) =>
  Effect.gen(function* () {
    const cards = casesOf(arena.world, arena.focals).flatMap(({ snapshot }) =>
      embeddingTexts(snapshot)
    );
    const indexed = yield* Effect.forEach(["small", "base"] as const, (model) =>
      indexFor(model, cards).pipe(
        Effect.map(({ vectors }) => [model, vectors] as const)
      )
    );
    const variant = "semantic+manifest+judgeall";
    const judge: typeof baselineDecisions = (focal, view, jev, ranked) =>
      baselineDecisions(focal, view, jev, ranked, variant);
    const baseline = {
      name: "baseline",
      version: variant,
      decide: judge,
    };
    return yield* judgeMatrix(arena, score, [
      baseline,
      ...judgeVariants(new Map(indexed), judge),
    ]);
  }).pipe(Effect.provide(memoEmbedder), Effect.withSpan("Retrieval.runJudge"));

export const runJudge = (arena: Arena, score: ArenaScorer) =>
  Effect.runPromise(withReceipt(run(arena, score)));
