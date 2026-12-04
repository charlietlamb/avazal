import { Effect } from "effect";
import { runsOf } from "../../src/links/linker-runs";
import { candidateGroups } from "../../src/links/linker-steps";
import { orgGraph } from "../../src/links/org-graph";
import { embedTexts, semanticTexts } from "../../src/links/semantic";
import type { World } from "./corpus";
import { addRegressionNeighbours } from "./regression-neighbours";

interface RegressionCandidateOptions {
  readonly neighbours?: boolean;
  readonly semantic?: boolean;
  readonly windowHours?: number;
}

const HOUR = 3_600_000;

export const regressionCandidates = (
  { inputs, set: { people } }: World,
  {
    neighbours = true,
    semantic = true,
    windowHours = 24,
  }: RegressionCandidateOptions = {}
) =>
  Effect.gen(function* () {
    if (!Number.isFinite(windowHours) || windowHours < 0) {
      return yield* Effect.die(
        new Error("windowHours must be a finite nonnegative number")
      );
    }
    const runs = runsOf(inputs, { members: people });
    const byOrg = yield* Effect.forEach([...runs.values()], (run) =>
      Effect.gen(function* () {
        const graph = orgGraph(run, new Map());
        const vectors = semantic
          ? yield* embedTexts(semanticTexts(run.state.index))
          : undefined;
        if (vectors?.missing.size) {
          return yield* Effect.die(
            new Error("Incomplete local benchmark embeddings")
          );
        }
        const groups = candidateGroups(graph, undefined, vectors, false);
        return neighbours
          ? addRegressionNeighbours(graph, groups, windowHours * HOUR, vectors)
          : groups;
      })
    );
    return byOrg.flat();
  }).pipe(Effect.withSpan("LinkBench.regressionCandidates"));
