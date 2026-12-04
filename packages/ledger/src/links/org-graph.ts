import type { Decision } from "./cascade";
import {
  clustersFrom,
  type Effective,
  effectiveGraph,
  type KeyedEdge,
} from "./effective";
import type { OrgRun } from "./extract";
import { linkKey } from "./link";
import { workItemsFrom } from "./membership";
import { type LinkPolicyShape, priorOf } from "./policy";
import type { LogRow } from "./revise";
import { previousWork } from "./work-items";

export type View = ReadonlyMap<string, LogRow>;

const extractedEdges = (
  run: OrgRun,
  subjectOf: (ref: string) => string
): KeyedEdge[] => [
  ...run.produced
    .filter(({ proposal }) => proposal.rel !== "same_person")
    .map(
      ({ proposal }): KeyedEdge => ({
        from: proposal.fromSubject,
        to: subjectOf(proposal.to),
        rel: proposal.rel,
        key: linkKey(proposal),
        tier: "extracted",
        confidence: priorOf(proposal.method, proposal.rel),
      })
    ),
  ...run.envelope.map(
    (edge): KeyedEdge => ({
      from: edge.from,
      to: subjectOf(edge.to),
      rel: edge.rel,
      key: linkKey({ from: edge.eventId, to: edge.to, rel: edge.rel }),
      tier: "asserted",
      confidence: 1,
    })
  ),
];

export const inferredEdge = (decision: Decision): KeyedEdge => ({
  from: decision.source,
  to: decision.target,
  rel: decision.rel,
  key: linkKey({
    from: decision.source,
    to: decision.target,
    rel: decision.rel,
  }),
  tier: "inferred",
  confidence: decision.final,
});

export const orgGraph = (run: OrgRun, view: View, policy: LinkPolicyShape) => {
  const subjectOf = (ref: string) => run.eventSubjects.get(ref) ?? ref;
  const previous = previousWork(run.orgId, view);
  const ends = { subjectOf, memberOf: previous.memberOf };
  const fresh = extractedEdges(run, subjectOf);
  const universe = [...run.state.index.subjects.keys()];
  const effective = (
    extra: readonly KeyedEdge[],
    refuted?: ReadonlySet<string>
  ) =>
    effectiveGraph(
      run.orgId,
      view,
      [...fresh, ...extra],
      policy,
      ends,
      refuted
    );
  return {
    run,
    previous,
    universe,
    effective,
    trusted: clustersFrom(universe, effective([])),
  };
};

export type OrgGraph = ReturnType<typeof orgGraph>;

export const workOf = (
  graph: OrgGraph,
  chosen: readonly Decision[],
  refuted: ReadonlySet<string>
) => {
  const { run } = graph;
  const effective: Effective = graph.effective(
    chosen.filter((d) => d.orgId === run.orgId).map(inferredEdge),
    refuted
  );
  return workItemsFrom({
    effective,
    orgId: run.orgId,
    previous: graph.previous,
    salt: run.lastSeq,
    universe: graph.universe,
    firstSeen: (subject) =>
      run.state.index.subjects.get(subject)?.first ?? Number.MAX_SAFE_INTEGER,
  });
};

export const decidedActors = (view: View) => {
  const decided = new Set<string>();
  for (const row of view.values()) {
    if (row.assertion.rel === "same_person" && row.assertion.op === "assert") {
      decided.add(`${row.assertion.organizationId}\n${row.assertion.from}`);
    }
  }
  return decided;
};
