import type { Decision } from "./cascade";
import type { OrgRun } from "./extract";
import type { IdentityDecision } from "./identity-suggest";
import { type LinkAssertion, linkKey } from "./link";
import type { WorkItem } from "./membership";
import { priorOf } from "./policy";

export interface LinkRow {
  readonly afterSeq: number;
  readonly assertion: LinkAssertion;
  readonly key: string;
}

const row = (assertion: LinkAssertion, afterSeq: number): LinkRow => ({
  key: linkKey(assertion),
  afterSeq,
  assertion,
});

const rounded = (p: number) => Math.round(p * 1000) / 1000;

export const extractedRows = (run: OrgRun, version: string): LinkRow[] => {
  const rows = new Map<string, LinkRow>();
  for (const { proposal, seq } of run.produced) {
    const next = row(
      {
        organizationId: run.orgId,
        op: "assert",
        from:
          proposal.rel === "same_person" ? proposal.fromSubject : proposal.from,
        to: proposal.to,
        rel: proposal.rel,
        tier: "extracted",
        confidence: priorOf(proposal.method, proposal.rel),
        method: proposal.method,
        linkerVersion: version,
        evidence: [proposal.evidence],
      },
      seq
    );
    if (!rows.has(next.key)) {
      rows.set(next.key, next);
    }
  }
  return [...rows.values()];
};

export const inferredRow = (
  decision: Decision,
  afterSeq: number,
  version: string
) =>
  row(
    {
      organizationId: decision.orgId,
      op: "assert",
      from: decision.source,
      to: decision.target,
      rel: decision.rel,
      tier: "inferred",
      confidence: rounded(decision.final),
      method: decision.judge === undefined ? "score" : "judge",
      linkerVersion: version,
      evidence: [
        {
          features: decision.features,
          ...(decision.judge === undefined
            ? {}
            : {
                judge: {
                  model: decision.judgeModel ?? "unknown",
                  answer: decision.judge,
                },
              }),
        },
      ],
    },
    afterSeq
  );

export const identityRow = (
  decision: IdentityDecision,
  afterSeq: number,
  version: string
) =>
  row(
    {
      organizationId: decision.orgId,
      op: "assert",
      from: decision.actor,
      to: decision.personId,
      rel: "same_person",
      tier: "inferred",
      confidence: rounded(decision.p),
      method: "judge",
      linkerVersion: version,
      evidence: [],
    },
    afterSeq
  );

export const mergedRow = (
  orgId: string,
  merge: { readonly from: string; readonly into: string },
  afterSeq: number,
  version: string
) =>
  row(
    {
      organizationId: orgId,
      op: "assert",
      from: merge.from,
      to: merge.into,
      rel: "merged_into",
      tier: "extracted",
      confidence: 1,
      method: "work-cluster",
      linkerVersion: version,
      evidence: [],
    },
    afterSeq
  );

export const workRows = (item: WorkItem, afterSeq: number, version: string) =>
  item.members.map((member) =>
    row(
      {
        organizationId: item.orgId,
        op: "assert",
        from: member.subject,
        to: `work:${item.id}`,
        rel: "part_of",
        tier: member.tier,
        confidence: rounded(member.confidence),
        method: "work-cluster",
        linkerVersion: version,
        evidence: member.via.length > 0 ? [{ links: member.via }] : [],
      },
      afterSeq
    )
  );
