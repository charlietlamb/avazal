import type { OrgMember } from "./identity";
import type { LinkRel } from "./link";
import type { LinkInput } from "./link-input";
import { type FreeText, makeOrgState, type OrgState, observe } from "./observe";
import type { Proposal, ScoreRequest } from "./proposal";
import { threadRootOf } from "./structural";
import { subjectKind } from "./subject-kind";

interface Produced {
  readonly proposal: Proposal;
  readonly seq: number;
}

interface EnvelopeEdge {
  readonly eventId: string;
  readonly from: string;
  readonly rel: LinkRel;
  readonly to: string;
}

export interface OrgRun {
  readonly envelope: EnvelopeEdge[];
  readonly eventSubjects: Map<string, string>;
  lastSeq: number;
  readonly orgId: string;
  readonly primary: Set<string>;
  readonly primaryActors: Set<string>;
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

const envelopeRels: Readonly<Record<string, LinkRel>> = {
  fixes: "fixes",
  refs: "refs",
  for: "refs",
  from: "from",
  implements: "implements",
  discusses: "discusses",
  reply_to: "reply_to",
  child_of: "child_of",
  reviews: "child_of",
  checks: "refs",
  merged_as: "merged_as",
  contains: "contains",
  ships: "ships",
  deploys: "ships",
};

const envelopeRel = (from: string, rel: string): LinkRel => {
  const mapped = envelopeRels[rel] ?? "mentions";
  return subjectKind(from) === "deploy" && mapped !== "mentions"
    ? "ships"
    : mapped;
};

const orgRun = (orgId: string, options: ExtractOptions): OrgRun => ({
  orgId,
  state: makeOrgState(
    options.members.filter((member) => member.orgId === orgId),
    options.freeText
  ),
  produced: [],
  requests: new Map(),
  envelope: [],
  eventSubjects: new Map(),
  primary: new Set(),
  primaryActors: new Set(),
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
    run.eventSubjects.set(input.id, input.subject);
    if (options.isPrimary(input)) {
      run.primary.add(input.subject);
      run.primary.add(threadRootOf(input));
      if (input.actor) {
        run.primaryActors.add(input.actor);
      }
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
        run.envelope.push({
          eventId: input.id,
          from: input.subject,
          to: ref.to,
          rel: envelopeRel(input.subject, ref.rel),
        });
      }
    }
  }
  return runs;
};
