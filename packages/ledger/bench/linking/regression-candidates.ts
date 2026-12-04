import { Effect } from "effect";
import type { LinkInput } from "../../src/links/link-input";
import { runsOf } from "../../src/links/linker-runs";
import { candidateGroups } from "../../src/links/linker-steps";
import { orgGraph } from "../../src/links/org-graph";
import { embedTexts, semanticTexts } from "../../src/links/semantic";
import { threadRootOf } from "../../src/links/structural";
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

const timeOf = ({ occurredAt }: LinkInput) => Date.parse(occurredAt);

export const visibleAt = (inputs: readonly LinkInput[], focal: LinkInput) =>
  inputs.filter(
    (input) =>
      input.organizationId === focal.organizationId &&
      (input.id === focal.id ||
        (input.seq < focal.seq && timeOf(input) < timeOf(focal)))
  );

export const sourcesOf = (inputs: readonly LinkInput[]) =>
  [...Map.groupBy(inputs, ({ subject }) => subject).values()].flatMap(
    ([first]) => (first && threadRootOf(first) === first.subject ? [first] : [])
  );

export const asOfCandidates = (
  world: World,
  focals: readonly LinkInput[],
  options?: RegressionCandidateOptions
) =>
  Effect.forEach(focals, (focal) =>
    regressionCandidates(
      { ...world, inputs: visibleAt(world.inputs, focal) },
      options
    ).pipe(
      Effect.map((groups) =>
        groups.filter(({ source }) => source.subject === threadRootOf(focal))
      )
    )
  ).pipe(
    Effect.map((groups) => groups.flat()),
    Effect.withSpan("LinkBench.asOfCandidates")
  );
