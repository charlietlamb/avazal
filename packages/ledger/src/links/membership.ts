import { Clusters, type Edge } from "./clusters";
import type { OrgRun } from "./extract";
import { type EdgeTier, linkKey } from "./link";
import { clusterRels, priorOf } from "./policy";
import type { LogRow } from "./revise";
import { isAnchor, subjectKind } from "./subject-kind";
import { workId } from "./work-items";

export interface KeyedEdge extends Edge {
  readonly confidence: number;
  readonly key: string;
  readonly tier: EdgeTier;
}

export interface Membership {
  readonly confidence: number;
  readonly subject: string;
  readonly tier: EdgeTier;
  readonly via: readonly string[];
}

export interface WorkItem {
  readonly anchor: string;
  readonly id: string;
  readonly members: readonly Membership[];
  readonly orgId: string;
  readonly subjects: readonly string[];
}

const VIA_LIMIT = 8;

const humanDecisions = (
  orgId: string,
  prior: ReadonlyMap<string, LogRow>,
  subjectOf: (ref: string) => string
) => {
  const rejected = new Set<string>();
  const confirmed: KeyedEdge[] = [];
  for (const row of prior.values()) {
    const { assertion } = row;
    if (assertion.organizationId !== orgId) {
      continue;
    }
    if (assertion.tier === "rejected") {
      rejected.add(row.key);
    } else if (assertion.tier === "confirmed" && assertion.op === "assert") {
      confirmed.push({
        from: subjectOf(assertion.from),
        to: subjectOf(assertion.to),
        rel: assertion.rel,
        key: row.key,
        tier: "confirmed",
        confidence: 1,
      });
    }
  }
  return { rejected, confirmed };
};

export const effectiveEdges = (
  run: OrgRun,
  prior: ReadonlyMap<string, LogRow>,
  inferred: readonly KeyedEdge[]
): KeyedEdge[] => {
  const subjectOf = (ref: string) => run.eventSubjects.get(ref) ?? ref;
  const { rejected, confirmed } = humanDecisions(run.orgId, prior, subjectOf);
  const extracted = run.produced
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
    );
  const envelope = run.envelope.map(
    (edge): KeyedEdge => ({
      from: edge.from,
      to: subjectOf(edge.to),
      rel: edge.rel,
      key: linkKey({ from: edge.eventId, to: edge.to, rel: edge.rel }),
      tier: "asserted",
      confidence: 1,
    })
  );
  return [...extracted, ...envelope, ...inferred, ...confirmed].filter(
    (edge) => !rejected.has(edge.key)
  );
};

export const clustersFrom = (
  subjects: Iterable<string>,
  edges: readonly Edge[]
) => {
  const clusters = new Clusters();
  for (const subject of subjects) {
    clusters.find(subject);
  }
  for (const edge of edges) {
    clusters.add(edge);
  }
  return clusters;
};

const viaOf = (edges: readonly KeyedEdge[]) => {
  const via = new Map<string, string[]>();
  for (const edge of edges) {
    for (const end of [edge.from, edge.to]) {
      const list = via.get(end) ?? [];
      if (list.length < VIA_LIMIT && !list.includes(edge.key)) {
        list.push(edge.key);
      }
      via.set(end, list);
    }
  }
  return via;
};

export const workItemsFrom = (
  orgId: string,
  subjects: Iterable<string>,
  edges: readonly KeyedEdge[],
  firstSeen: (subject: string) => number
): WorkItem[] => {
  const bridging = edges.filter((edge) => clusterRels.has(edge.rel));
  const all = [...subjects];
  const full = clustersFrom(all, bridging);
  const strong = clustersFrom(
    all,
    bridging.filter((edge) => edge.tier !== "inferred")
  );
  const weakest = new Map<string, number>();
  for (const edge of bridging) {
    if (edge.tier === "inferred") {
      const root = full.find(edge.from);
      weakest.set(root, Math.min(weakest.get(root) ?? 1, edge.confidence));
    }
  }
  const via = viaOf(bridging);
  return [...full.groups()].flatMap(([root, members]) => {
    const anchor = members
      .filter((subject) => isAnchor(subjectKind(subject)))
      .sort((a, b) => firstSeen(a) - firstSeen(b) || a.localeCompare(b))[0];
    if (!anchor) {
      return [];
    }
    const anchorRoot = strong.find(anchor);
    const sorted = members.sort();
    return [
      {
        id: workId(orgId, anchor),
        orgId,
        anchor,
        subjects: sorted,
        members: sorted.map(
          (subject): Membership =>
            strong.find(subject) === anchorRoot
              ? {
                  subject,
                  tier: "extracted",
                  confidence: 1,
                  via: via.get(subject) ?? [],
                }
              : {
                  subject,
                  tier: "inferred",
                  confidence: weakest.get(root) ?? 0,
                  via: via.get(subject) ?? [],
                }
        ),
      },
    ];
  });
};
