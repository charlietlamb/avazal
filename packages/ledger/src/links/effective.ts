import { Clusters, type Edge } from "./clusters";
import type { EdgeTier, LinkRel } from "./link";
import { bridges, follows, type LinkPolicyShape } from "./policy";
import {
  isHuman,
  isLive,
  isRejection,
  type LogRow,
  pairKey,
  viewKey,
} from "./revise";

export interface KeyedEdge extends Edge {
  readonly confidence: number;
  readonly key: string;
  readonly tier: EdgeTier;
}

export interface Effective {
  readonly apart: readonly (readonly [string, string])[];
  readonly edges: readonly KeyedEdge[];
  readonly shared: readonly KeyedEdge[];
}

export interface Endpoints {
  readonly memberOf: (work: string) => string | undefined;
  readonly subjectOf: (ref: string) => string;
}

const tierRank: Readonly<Record<EdgeTier, number>> = {
  confirmed: 0,
  verified: 1,
  asserted: 1,
  extracted: 2,
  inferred: 3,
  rejected: 4,
};

const endpoint = (ends: Endpoints, ref: string) =>
  ref.startsWith("work:") ? ends.memberOf(ref) : ends.subjectOf(ref);

const humanRel = (row: LogRow): LinkRel =>
  row.assertion.rel === "part_of" && isHuman(row) ? "refs" : row.assertion.rel;

const strongestFirst = (a: KeyedEdge, b: KeyedEdge) =>
  tierRank[a.tier] - tierRank[b.tier] || b.confidence - a.confidence;

export const effectiveGraph = (
  orgId: string,
  view: ReadonlyMap<string, LogRow>,
  fresh: readonly KeyedEdge[],
  policy: LinkPolicyShape,
  ends: Endpoints,
  refuted: ReadonlySet<string> = new Set()
): Effective => {
  const apart = new Map<string, readonly [string, string]>();
  const candidates = new Map<string, KeyedEdge>();
  for (const row of view.values()) {
    const { assertion } = row;
    const from = endpoint(ends, assertion.from);
    const to = endpoint(ends, assertion.to);
    if (assertion.organizationId !== orgId || !from || !to || from === to) {
      continue;
    }
    if (isRejection(assertion)) {
      apart.set(pairKey(from, to), [from, to]);
    } else if (isLive(row) && !refuted.has(viewKey(orgId, row.key))) {
      candidates.set(row.key, {
        from,
        to,
        rel: humanRel(row),
        key: row.key,
        tier: assertion.tier,
        confidence: assertion.confidence,
      });
    }
  }
  for (const edge of fresh) {
    if (!(refuted.has(viewKey(orgId, edge.key)) || candidates.has(edge.key))) {
      candidates.set(edge.key, edge);
    }
  }
  const kept = [...candidates.values()]
    .filter((edge) => !apart.has(pairKey(edge.from, edge.to)))
    .sort(strongestFirst);
  return {
    apart: [...apart.values()],
    edges: kept.filter((edge) => bridges(policy, edge)),
    shared: kept.filter(
      (edge) => follows(policy, edge) && !bridges(policy, edge)
    ),
  };
};

export const clustersFrom = (
  subjects: Iterable<string>,
  effective: Pick<Effective, "apart" | "edges">
) => {
  const clusters = new Clusters();
  for (const subject of subjects) {
    clusters.find(subject);
  }
  for (const [a, b] of effective.apart) {
    clusters.keepApart(a, b);
  }
  for (const edge of effective.edges) {
    clusters.add(edge);
  }
  return clusters;
};
