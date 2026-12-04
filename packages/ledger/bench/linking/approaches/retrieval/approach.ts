import { Effect } from "effect";
import type { OrgMember } from "../../../../src/links/identity";
import type { LinkInput } from "../../../../src/links/link-input";
import type { Graph } from "./graph";
import { observedGraph } from "./observed-graph";
import { type AskChoice, rerank } from "./rerank";
import { rewriteFromThread } from "./rewrite";
import { shortlist, snapshotOf, type Vectors, variants } from "./shortlist";

interface RetrievalView {
  readonly events: readonly LinkInput[];
  readonly members: readonly OrgMember[];
}

type Options<E, R> = Parameters<typeof shortlist>[2] & {
  readonly choice?: {
    readonly depth: Parameters<typeof rerank<E, R>>[2];
    readonly ask: Parameters<typeof rerank<E, R>>[3];
  };
  readonly graph?: Graph;
  readonly rewrite?: AskChoice<E, R>;
  readonly variant: keyof typeof variants;
  readonly vectors: Vectors;
};

export const decideWithRetrieval = <A, E, R, J, S>(
  focal: LinkInput,
  view: RetrievalView,
  options: Options<E, R>,
  baselineJudge: (targets: readonly string[]) => Effect.Effect<A, J, S>
) =>
  Effect.gen(function* () {
    const snapshot = snapshotOf(focal, view.events);
    const variant = variants[options.variant];
    const graph =
      options.graph ??
      ("graphHours" in variant
        ? observedGraph(focal, snapshot.events, view.members)?.graph
        : undefined);
    const rewrite = options.rewrite
      ? yield* rewriteFromThread(snapshot, options.rewrite)
      : undefined;
    const targets = shortlist(
      snapshot,
      variant,
      options,
      options.vectors,
      graph,
      rewrite
    );
    const ranked = options.choice
      ? yield* rerank(
          snapshot,
          targets,
          options.choice.depth,
          options.choice.ask
        )
      : targets;
    return yield* baselineJudge(ranked);
  }).pipe(Effect.withSpan("Retrieval.decide"));
