import { Effect } from "effect";
import { makeRegressionCorpus } from "./corpora/synthetic/regression";
import { worldOf } from "./corpus";
import { classRelation } from "./paired-judge";
import { asOfCandidates, sourcesOf } from "./regression-candidates";
import { ratio } from "./tally";
import { edgeKey } from "./truth";

const split = process.argv[2];
if (split !== "dev" && split !== "test") {
  throw new Error(
    "Usage: bun bench/linking/regression-shortlist.ts <dev|test>"
  );
}

const corpus = makeRegressionCorpus(split);
const world = worldOf(corpus);
const { set, inputs, truth } = world;
const useEmbeddings = process.argv.includes("--semantic");
const sources = sourcesOf(inputs);
const shortlist = await Effect.runPromise(
  asOfCandidates(world, sources, { neighbours: false, semantic: false })
);
const expanded = asOfCandidates(world, sources, { semantic: useEmbeddings });
const hybrid = useEmbeddings
  ? await Effect.runPromise(
      expanded.pipe(
        Effect.provide((await import("./local-embedder")).LocalEmbedderLive())
      )
    )
  : await Effect.runPromise(expanded);
const negativeSources = new Set(
  set.workItems
    .filter(({ decoyKind }) => decoyKind === "off-topic-thread")
    .flatMap(({ subjects }) => subjects)
);

const results = [
  ["baseline", shortlist.filter(({ source }) => source.kind !== "deploy")],
  ["manifest", shortlist],
  [useEmbeddings ? "hybrid+neighbours" : "neighbours", hybrid],
] as const;
const reports = results.map(([variant, groups]) => {
  const pairs = new Map(
    groups.flatMap((group) =>
      group.candidates.map(({ target }) => {
        const source = group.source.subject;
        const rel = classRelation(group);
        return [
          edgeKey(source, rel, target.subject),
          {
            source,
            rel,
            target: target.subject,
            mergedAt: target.mergedAt,
            targetAt: target.first,
            sourceAt: group.source.first,
            kind: target.kind,
          },
        ] as const;
      })
    )
  );
  const classes = Object.fromEntries(
    [...Map.groupBy(truth.links, ({ cls }) => cls)].map(([cls, links]) => {
      const retrieved = links.filter(({ source, rel, to }) =>
        pairs.has(edgeKey(source, rel, to))
      ).length;
      return [
        cls,
        {
          retrieved,
          total: links.length,
          recall: ratio(retrieved, links.length),
        },
      ];
    })
  );
  const postDeploy = truth.links.flatMap(({ source, to, rel, cls }) => {
    if (cls !== "thread→pr" && cls !== "thread→ticket") {
      return [];
    }
    const at = inputs.find((input) => input.subject === source)?.occurredAt;
    const exposure = corpus.exposedAt.get(source);
    return at && exposure
      ? [
          {
            hours: (Date.parse(at) - Date.parse(exposure)) / 3_600_000,
            cls,
            retrieved: pairs.has(edgeKey(source, rel, to)),
          },
        ]
      : [];
  });
  return {
    variant,
    groups: groups.length,
    pairs: pairs.size,
    classes,
    postDeploy,
    futurePairs: [...pairs.values()].filter(
      ({ targetAt, sourceAt }) => targetAt > sourceAt
    ).length,
    sameWorkWrongThreadPrPairs: [...pairs.values()].filter(
      ({ source, rel, kind, target }) =>
        rel === "discusses" &&
        kind === "pr" &&
        truth.sameItem(source, target) &&
        !truth.edge(source, rel, target)
    ).length,
    negativeThreadsWithCandidates: new Set(
      [...pairs.values()]
        .filter(({ source }) => negativeSources.has(source))
        .map(({ source }) => source)
    ).size,
    negativeThreads: negativeSources.size,
    deployPrPairs: [...pairs.values()].filter(
      ({ rel, kind }) => rel === "touches" && kind === "pr"
    ).length,
    ineligibleDeployPrPairs: [...pairs.values()].filter(
      ({ rel, kind, mergedAt, sourceAt }) =>
        rel === "touches" &&
        kind === "pr" &&
        (mergedAt === undefined || mergedAt > sourceAt)
    ).length,
    unlabeledDeployPrPairs: [...pairs.values()].filter(
      ({ source, rel, kind, target }) =>
        rel === "touches" && kind === "pr" && !truth.edge(source, rel, target)
    ).length,
  };
});

process.stdout.write(
  `${JSON.stringify({ split, events: inputs.length, results: reports }, null, 2)}\n`
);
