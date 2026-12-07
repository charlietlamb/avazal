import type { EvalEvent } from "./corpus-view";
import type { EdgeRow, MemberRow } from "./harness";

export type View = "built" | "suggested";

const SUGGESTED = new Set(["inferred", "auto"]);

const unionFind = () => {
  const parent = new Map<string, string>();
  const find = (node: string): string => {
    const up = parent.get(node) ?? node;
    if (up === node) {
      return node;
    }
    const top = find(up);
    parent.set(node, top);
    return top;
  };
  const union = (left: string, right: string) => {
    const a = find(left);
    const b = find(right);
    if (a !== b) {
      parent.set(a, b);
    }
    parent.set(left, find(left));
    parent.set(right, find(right));
  };
  return { find, union, has: (node: string) => parent.has(node) };
};

const workNode = (workId: string) => `work:${workId}`;

export const predictedSets = (
  events: readonly EvalEvent[],
  members: readonly MemberRow[],
  edges: readonly EdgeRow[],
  view: View
) => {
  const groups = unionFind();
  const attached = new Map<string, string[]>();
  const attach = (subject: string, node: string) =>
    attached.set(subject, [...(attached.get(subject) ?? []), node]);
  for (const member of members) {
    if (member.kind === "part_of") {
      groups.union(member.subject, workNode(member.work_id));
    } else {
      attach(member.subject, workNode(member.work_id));
    }
  }
  const repliesTo = new Map(
    edges
      .filter(({ rel, tier }) => rel === "replies_to" && tier !== "rejected")
      .map(({ from, to }) => [from, to])
  );
  if (view === "suggested") {
    for (const edge of edges.filter(({ tier }) => SUGGESTED.has(tier))) {
      if (edge.rel_class === "cluster") {
        groups.union(edge.from, edge.to);
      } else if (edge.rel_class === "shared") {
        attach(edge.from, edge.to);
      }
    }
  }
  const known = (subject: string) =>
    groups.has(subject) || attached.has(subject);
  const setOf = (subject: string) => {
    const shared = (attached.get(subject) ?? []).map(groups.find);
    const own = groups.has(subject) || shared.length === 0;
    return [...new Set([...(own ? [groups.find(subject)] : []), ...shared])];
  };
  const conversation = (subject: string, seen = new Set<string>()): string => {
    const root = repliesTo.get(subject);
    return root === undefined || seen.has(root)
      ? subject
      : conversation(root, seen.add(subject));
  };
  const placed = (subject: string, doc: string) => {
    if (known(subject)) {
      return subject;
    }
    const root = conversation(subject);
    return known(root) ? root : doc;
  };
  return new Map(
    events.map(({ id, event, doc }) => [id, setOf(placed(event.subject, doc))])
  );
};
