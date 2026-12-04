import { candidateGroups } from "../../../../src/links/linker-steps";
import { orgGraph } from "../../../../src/links/org-graph";
import { threadRootOf } from "../../../../src/links/structural";
import type { DevCase } from "./cases";
import type { observedGraph } from "./observed-graph";

export const baselineTargets = (
  { snapshot }: DevCase,
  context: ReturnType<typeof observedGraph>
) => {
  if (!context) {
    return [];
  }
  const { focal, anchors } = snapshot;
  const eligible = new Set(anchors.map(({ subject }) => subject));
  const source = threadRootOf(focal);
  return [
    ...new Set(
      candidateGroups(orgGraph(context.run, new Map()), undefined, undefined, false)
        .filter((group) => group.source.subject === source)
        .flatMap(({ candidates }) =>
          candidates
            .map(({ target }) => target.subject)
            .filter((target) => eligible.has(target))
        )
    ),
  ];
};
