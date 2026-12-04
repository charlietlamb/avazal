export interface SignedEdge {
  readonly left: string;
  readonly right: string;
  readonly weight: number;
}

const pair = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);

export const partition = (
  nodes: readonly string[],
  edges: readonly SignedEdge[]
) => {
  const weights = new Map(
    edges.map(({ left, right, weight }) => [pair(left, right), weight])
  );
  const groups = new Map(nodes.map((node) => [node, [node]]));
  for (const { left, right, weight } of [...edges].sort(
    (a, b) =>
      b.weight - a.weight ||
      pair(a.left, a.right).localeCompare(pair(b.left, b.right))
  )) {
    const a = groups.get(left);
    const b = groups.get(right);
    if (!(a && b) || a === b || weight <= 0) {
      continue;
    }
    let gain = 0;
    let blocked = false;
    for (const x of a) {
      for (const y of b) {
        const value = weights.get(pair(x, y)) ?? 0;
        gain += value;
        blocked ||= value === Number.NEGATIVE_INFINITY;
      }
    }
    if (!blocked && gain > 0) {
      const merged = [...a, ...b];
      for (const node of merged) {
        groups.set(node, merged);
      }
    }
  }
  return groups;
};
