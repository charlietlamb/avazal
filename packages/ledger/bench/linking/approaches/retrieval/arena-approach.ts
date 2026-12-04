import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import type { AsOfView, JevClient, LinkApproach } from "../../arena/contract";
import { decideWithRetrieval } from "./approach";
import { legacyTargets } from "./legacy-shortlist";
import { observedGraph } from "./observed-graph";
import { rerankDepths } from "./rerank";
import {
  choicePoolDepth,
  comparison,
  type Model,
  snapshotOf,
  type Vectors,
  variants,
} from "./shortlist";

type RankedJudge = (
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient,
  ranked: readonly string[]
) => ReturnType<LinkApproach["decide"]>;

const judgeDepths = [3, 5, 10] as const;

const arenaApproach = (
  variant: keyof typeof variants,
  vectors: Vectors,
  judge: RankedJudge,
  judgeDepth: number,
  depth?: (typeof rerankDepths)[number] | "rewrite"
): LinkApproach => ({
  name: `retrieval-${typeof depth === "number" ? `choice-${depth}` : (depth ?? variant)}@${judgeDepth}`,
  version: "1",
  decide: (focal, view, jev) => {
    const ask = (state: unknown, questions: Parameters<typeof jev.decide>[1]) =>
      jev.decide(state, questions).pipe(Effect.map(({ answers }) => answers));
    return decideWithRetrieval(
      focal,
      view,
      {
        ...comparison,
        k: depth === undefined ? judgeDepth : choicePoolDepth,
        variant,
        vectors,
        ...(depth === "rewrite" && { rewrite: ask }),
        ...(typeof depth === "number" && { choice: { depth, ask } }),
      },
      (ranked) => judge(focal, view, jev, ranked.slice(0, judgeDepth))
    );
  },
});

export const judgeVariants = (
  models: ReadonlyMap<Model, Vectors>,
  judge: RankedJudge
) =>
  judgeDepths.flatMap((judgeDepth) => [
    {
      name: `retrieval-legacy@${judgeDepth}`,
      version: "1",
      decide: (focal, view, jev) =>
        Effect.suspend(() => {
          const snapshot = snapshotOf(focal, view.events);
          const context = observedGraph(focal, snapshot.events, view.members);
          return judge(
            focal,
            view,
            jev,
            legacyTargets(snapshot, context).slice(0, judgeDepth)
          );
        }),
    } satisfies LinkApproach,
    ...Object.keys(variants).map((name) => {
      const variant = variants[name as keyof typeof variants];
      return arenaApproach(
        name as keyof typeof variants,
        "dense" in variant
          ? (models.get(variant.dense) ?? new Map())
          : new Map(),
        judge,
        judgeDepth
      );
    }),
    ...[...rerankDepths, "rewrite" as const].map((depth) =>
      arenaApproach(
        "dense",
        models.get("small") ?? new Map(),
        judge,
        judgeDepth,
        depth
      )
    ),
  ]);
