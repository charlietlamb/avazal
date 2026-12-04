import { Clusters, type Edge } from "./clusters";
import type { OrgMember } from "./identity";
import type { LinkInput } from "./link-input";
import { type FreeText, makeOrgState, type OrgState, observe } from "./observe";
import { clusterRels } from "./policy";
import type { Proposal, ScoreRequest } from "./proposal";

export interface Produced {
  readonly proposal: Proposal;
  readonly seq: number;
}

export interface OrgRun {
  readonly envelope: Edge[];
  lastSeq: number;
  readonly orgId: string;
  readonly primary: Set<string>;
  readonly produced: Produced[];
  readonly requests: Map<string, ScoreRequest[]>;
  readonly state: OrgState;
}

export interface ExtractOptions {
  readonly freeText: FreeText;
  readonly isPrimary: (input: LinkInput) => boolean;
  readonly members: readonly OrgMember[];
  readonly useEnvelopeRefs: boolean;
}

const orgRun = (orgId: string, options: ExtractOptions): OrgRun => ({
  orgId,
  state: makeOrgState(
    options.members.filter((member) => member.orgId === orgId),
    options.freeText
  ),
  produced: [],
  requests: new Map(),
  envelope: [],
  primary: new Set(),
  lastSeq: 0,
});

export const extract = (
  events: Iterable<LinkInput>,
  options: ExtractOptions
) => {
  const runs = new Map<string, OrgRun>();
  for (const input of events) {
    const run =
      runs.get(input.organizationId) ?? orgRun(input.organizationId, options);
    runs.set(input.organizationId, run);
    run.lastSeq = Math.max(run.lastSeq, input.seq);
    if (options.isPrimary(input)) {
      run.primary.add(input.subject);
    }
    const found = observe(run.state, input);
    for (const proposal of found.proposals) {
      run.produced.push({ proposal, seq: input.seq });
    }
    for (const request of found.requests) {
      const list = run.requests.get(request.source) ?? [];
      list.push(request);
      run.requests.set(request.source, list);
    }
    if (options.useEnvelopeRefs) {
      for (const ref of input.refs ?? []) {
        if (ref.rel !== "mentions") {
          run.envelope.push({ from: input.subject, to: ref.to, rel: "refs" });
        }
      }
    }
  }
  return runs;
};

export const clustersOf = (run: OrgRun, extra: readonly Edge[] = []) => {
  const clusters = new Clusters();
  for (const subject of run.state.index.subjects.keys()) {
    clusters.find(subject);
  }
  for (const { proposal } of run.produced) {
    if (clusterRels.has(proposal.rel)) {
      clusters.add({
        from: proposal.fromSubject,
        to: proposal.to,
        rel: proposal.rel,
      });
    }
  }
  for (const edge of [...run.envelope, ...extra]) {
    clusters.add(edge);
  }
  return clusters;
};
