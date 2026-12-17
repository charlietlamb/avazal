import { workIdOf } from "./ids";
import type { Anchor } from "./store/anchors";
import type { LinkEdge } from "./store/bridges";

export interface Component {
  readonly anchors: readonly Anchor[];
  readonly edges: readonly LinkEdge[];
  readonly id: string;
  readonly nodes: readonly string[];
  readonly root: Anchor;
  readonly via: ReadonlyMap<string, string>;
}

const byAge = (left: Anchor, right: Anchor) =>
  left.firstSeq - right.firstSeq || (left.subject < right.subject ? -1 : 1);

const groupsOf = (nodes: readonly string[], edges: readonly LinkEdge[]) => {
  const parent = new Map(nodes.map((node) => [node, node]));
  const find = (node: string): string => {
    let current = node;
    let up = parent.get(current) ?? current;
    while (up !== current) {
      const grandparent = parent.get(up) ?? up;
      parent.set(current, grandparent);
      current = up;
      up = grandparent;
    }
    return current;
  };
  for (const edge of edges) {
    parent.set(find(edge.from), find(edge.to));
  }
  return { find, groups: Map.groupBy(nodes, find) };
};

const treeVia = (root: string, edges: readonly LinkEdge[]) => {
  const adjacency = Map.groupBy(
    edges.flatMap((edge) => [
      { node: edge.from, key: edge.key, other: edge.to },
      { node: edge.to, key: edge.key, other: edge.from },
    ]),
    ({ node }) => node
  );
  const via = new Map<string, string>();
  const seen = new Set([root]);
  const queue = [root];
  for (const node of queue) {
    const steps = (adjacency.get(node) ?? []).toSorted(
      (left, right) =>
        (left.key < right.key ? -1 : 1) || (left.other < right.other ? -1 : 1)
    );
    for (const { key, other } of steps) {
      if (!seen.has(other)) {
        seen.add(other);
        via.set(other, key);
        queue.push(other);
      }
    }
  }
  return via;
};

export const componentsOf = (
  orgId: string,
  nodes: readonly string[],
  edges: readonly LinkEdge[],
  anchors: ReadonlyMap<string, Anchor>
): Component[] => {
  const { find, groups } = groupsOf(nodes, edges);
  const edgesByGroup = Map.groupBy(edges, (edge) => find(edge.from));
  return [...groups.values()].flatMap((members) => {
    const sorted = members
      .flatMap((node) => anchors.get(node) ?? [])
      .toSorted(byAge);
    const [root] = sorted;
    if (root === undefined) {
      return [];
    }
    const inside = edgesByGroup.get(find(root.subject)) ?? [];
    return [
      {
        id: workIdOf(orgId, root.subject),
        root,
        anchors: sorted,
        nodes: members,
        edges: inside,
        via: treeVia(root.subject, inside),
      },
    ];
  });
};
