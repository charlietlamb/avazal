import { clustersFrom } from "../../../../src/links/effective";
import type { OrgMember } from "../../../../src/links/identity";
import type { LinkInput } from "../../../../src/links/link-input";
import { runsOf } from "../../../../src/links/linker-runs";
import { orgGraph } from "../../../../src/links/org-graph";

export const observedGraph = (
  focal: LinkInput,
  events: readonly LinkInput[],
  members: readonly OrgMember[] = []
) => {
  const run = runsOf(events, { members }).get(focal.organizationId);
  if (!run) {
    return;
  }
  const graph = orgGraph(run, new Map());
  const universe = new Set(graph.universe);
  const effective = graph.effective([]);
  const seen = ({ from, to }: { from: string; to: string }) =>
    universe.has(from) && universe.has(to);
  const clusters = clustersFrom(universe, {
    apart: effective.apart,
    edges: effective.edges.filter(seen),
  });
  const byRoot = Map.groupBy(universe, (subject) => clusters.find(subject));
  const shipped = Map.groupBy(
    effective.shared.filter((edge) => edge.rel === "ships" && seen(edge)),
    ({ from }) => from
  );
  return {
    org: graph,
    graph: {
      person: (actor: string) => run.state.directory.person(actor) ?? actor,
      members: (subject: string) => byRoot.get(clusters.find(subject)) ?? [],
      shipped: (deploy: string) =>
        shipped.get(deploy)?.map(({ to }) => to) ?? [],
    },
  };
};
