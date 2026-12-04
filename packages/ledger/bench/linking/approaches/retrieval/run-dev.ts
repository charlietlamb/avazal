import { Effect } from "effect";
import { baselineTargets } from "./baseline";
import { devCases } from "./cases";
import { embedCards, loadEmbedder } from "./embeddings";
import { summarize } from "./metrics";
import { observedGraph } from "./observed-graph";
import { embeddingTexts, type Model, shortlist, type Vectors, variants } from "./shortlist";

const timed = <A>(f: () => A) => {
  const started = performance.now();
  const value = f();
  return { value, ms: performance.now() - started };
};

const benchmark = Effect.gen(function* () {
  const queries = devCases();
  const cards = queries.flatMap(({ snapshot }) => embeddingTexts(snapshot));
  const models = new Map<Model, Vectors>();
  const index = yield* Effect.forEach(["small", "base"] as const, (model) =>
    Effect.scoped(Effect.gen(function* () {
      const start = performance.now();
      const embed = yield* Effect.acquireRelease(
        loadEmbedder(model),
        (value) => Effect.promise(() => value.dispose()).pipe(Effect.ignoreLogged)
      );
      const loadMs = performance.now() - start;
      const vectors = yield* embedCards(embed, cards);
      const embedMs = performance.now() - start - loadMs;
      models.set(model, vectors);
      return { model, vectors: vectors.size, loadMs, embedMs };
    }))
  );
  const contexts = queries.map((query) => {
    const { focal, events } = query.snapshot;
    return { query, context: timed(() => observedGraph(focal, events)) };
  });
  const baseline = summarize(contexts.map(({ query, context }) => {
    const { value, ms } = timed(() => baselineTargets(query, context.value));
    return { query, targets: value, ms: ms + context.ms };
  }));
  const reports = Object.entries(variants).flatMap(([name, variant]) => {
    const vectors = "dense" in variant
      ? models.get(variant.dense) ?? new Map()
      : new Map();
    return [1, 7, 30, 60].flatMap((lookbackDays) =>
      [10, 60].map((rrfConstant) => {
        const observations = contexts.map(({ query, context }) => {
          const { ms, value } = timed(() =>
            shortlist(query.snapshot, variant, { k: 10, rrfConstant, lookbackDays }, vectors, context.value?.graph)
          );
          const graphMs = "graphHours" in variant ? context.ms : 0;
          return { query, targets: value.targets, ms: ms + graphMs };
        });
        return { name, lookbackDays, rrfConstant, ...summarize(observations) };
      })
    );
  });
  return { split: "dev", paidUsd: 0, downstream: "not run", index, baseline, reports };
});

if (import.meta.main) {
  const results = await Effect.runPromise(benchmark);
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
}
