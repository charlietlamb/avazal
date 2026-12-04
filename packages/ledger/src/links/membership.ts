import type { Clusters } from "./clusters";
import { clustersFrom, type Effective, type KeyedEdge } from "./effective";
import type { EdgeTier } from "./link";
import { viewKey } from "./revise";
import { isAnchor, subjectKind } from "./subject-kind";
import { assignIds, type PreviousWork } from "./work-items";

interface Membership {
  readonly confidence: number;
  readonly subject: string;
  readonly tier: EdgeTier;
  readonly via: readonly string[];
}

interface Touch {
  readonly confidence: number;
  readonly key: string;
  readonly subject: string;
  readonly tier: EdgeTier;
}

export interface WorkItem {
  readonly anchor: string;
  readonly anchors: number;
  readonly id: string;
  readonly members: readonly Membership[];
  readonly orgId: string;
  readonly subjects: readonly string[];
  readonly touches: readonly Touch[];
}

export interface WorkState {
  readonly items: readonly WorkItem[];
  readonly merged: readonly { readonly from: string; readonly into: string }[];
  readonly refused: number;
  readonly stale: readonly string[];
}

export interface WorkInput {
  readonly effective: Effective;
  readonly firstSeen: (subject: string) => number;
  readonly orgId: string;
  readonly previous: PreviousWork;
  readonly salt: number;
  readonly universe: readonly string[];
}

const VIA_LIMIT = 8;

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

const weakestInferred = (full: Clusters, edges: readonly KeyedEdge[]) => {
  const weakest = new Map<string, number>();
  for (const edge of edges) {
    if (edge.tier === "inferred") {
      const root = full.find(edge.from);
      weakest.set(root, Math.min(weakest.get(root) ?? 1, edge.confidence));
    }
  }
  return weakest;
};

export const workItemsFrom = (input: WorkInput): WorkState => {
  const { effective, universe, previous } = input;
  const full = clustersFrom(universe, effective);
  const strong = clustersFrom(universe, {
    apart: effective.apart,
    edges: effective.edges.filter((edge) => edge.tier !== "inferred"),
  });
  const inUniverse = new Set(universe);
  const groups = [...full.groups()].flatMap(([root, members]) => {
    const anchors = members.filter((subject) => isAnchor(subjectKind(subject)));
    const anchor = anchors.sort(
      (a, b) => input.firstSeen(a) - input.firstSeen(b) || a.localeCompare(b)
    )[0];
    return anchor ? [{ root, anchor, anchors: anchors.length, members }] : [];
  });
  const { ids, merged } = assignIds(input.orgId, groups, previous, input.salt);
  const refOfRoot = new Map(
    groups.map((group, index) => [group.root, ids.get(index) ?? ""])
  );
  const refOf = (subject: string) => refOfRoot.get(full.find(subject));
  const weakest = weakestInferred(full, effective.edges);
  const via = viaOf(effective.edges);
  const touches = new Map<string, Touch[]>();
  for (const edge of effective.shared) {
    const target = refOf(edge.to);
    if (target && inUniverse.has(edge.from) && refOf(edge.from) !== target) {
      const list = touches.get(target) ?? [];
      list.push({
        subject: edge.from,
        key: edge.key,
        tier: edge.tier,
        confidence: edge.confidence,
      });
      touches.set(target, list);
    }
  }
  const items = groups.map((group, index): WorkItem => {
    const ref = ids.get(index) ?? "";
    const anchorRoot = strong.find(group.anchor);
    const subjects = group.members
      .filter((subject) => inUniverse.has(subject))
      .sort();
    return {
      id: ref.slice("work:".length),
      orgId: input.orgId,
      anchor: group.anchor,
      anchors: group.anchors,
      subjects,
      touches: touches.get(ref) ?? [],
      members: subjects.map((subject) =>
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
              confidence: weakest.get(group.root) ?? 0,
              via: via.get(subject) ?? [],
            }
      ),
    };
  });
  const stale = universe.flatMap((subject) => {
    const held = previous.heldBy.get(subject);
    return held && !held.human && held.work !== refOf(subject)
      ? [viewKey(input.orgId, held.key)]
      : [];
  });
  return { items, merged, stale, refused: full.refused };
};
