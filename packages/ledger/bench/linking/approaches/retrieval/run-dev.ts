import { Effect } from "effect";
import type { Arena } from "../../arena/tiers";
import { casesOf } from "./cases";
import { indexFor } from "./embeddings";
import { legacyTargets } from "./legacy-shortlist";
import { summarize } from "./metrics";
import { observedGraph } from "./observed-graph";
import {
  embeddingTexts,
  type Model,
  shortlist,
  type Vectors,
  variants,
} from "./shortlist";

const timed = <A>(f: () => A) => {
  const started = performance.now();
  const value = f();
  return { value, ms: performance.now() - started };
};

const benchmark = ({ world, focals }: Arena) =>
  Effect.gen(function* () {
    const queries = casesOf(world, focals);
    const cards = queries.flatMap(({ snapshot }) => embeddingTexts(snapshot));
    const models = new Map<Model, Vectors>();
    const index = yield* Effect.forEach(["small", "base"] as const, (model) =>
      Effect.gen(function* () {
        const { vectors, ...timing } = yield* indexFor(model, cards);
        models.set(model, vectors);
        return { model, vectors: vectors.size, ...timing };
      })
    );
    const contexts = queries.map((query) => {
      const { focal, events } = query.snapshot;
      return {
        query,
        context: timed(() => observedGraph(focal, events, world.set.people)),
      };
    });
    const legacy = summarize(
      contexts.map(({ query, context }) => {
        const { value, ms } = timed(() =>
          legacyTargets(query.snapshot, context.value)
        );
        return { query, targets: value, ms: ms + context.ms };
      })
    );
    const reports = Object.entries(variants).flatMap(([name, variant]) => {
      const vectors =
        "dense" in variant
          ? (models.get(variant.dense) ?? new Map())
          : new Map();
      return [1, 7, 30, 60].flatMap((lookbackDays) =>
        [10, 60].map((rrfConstant) => {
          const observations = contexts.map(({ query, context }) => {
            const { ms, value } = timed(() =>
              shortlist(
                query.snapshot,
                variant,
                { k: 10, rrfConstant, lookbackDays },
                vectors,
                context.value?.graph
              )
            );
            const graphMs = "graphHours" in variant ? context.ms : 0;
            return { query, targets: value, ms: ms + graphMs };
          });
          return {
            name,
            lookbackDays,
            rrfConstant,
            ...summarize(observations),
          };
        })
      );
    });
    return {
      split: "dev",
      paidUsd: 0,
      downstream: "not run",
      index,
      legacy,
      reports,
    };
  });

export const runDev = (arena: Arena) => Effect.runPromise(benchmark(arena));
