import { candidateGroups } from "../../../../src/links/linker-steps";
import { threadRootOf } from "../../../../src/links/structural";
import type { observedGraph } from "./observed-graph";
import type { snapshotOf } from "./shortlist";

export const legacyTargets = (
  snapshot: ReturnType<typeof snapshotOf>,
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
      candidateGroups(context.org, undefined, undefined, false)
        .filter((group) => group.source.subject === source)
        .flatMap(({ candidates }) =>
          candidates
            .map(({ target }) => target.subject)
            .filter((target) => eligible.has(target))
        )
    ),
  ];
};
