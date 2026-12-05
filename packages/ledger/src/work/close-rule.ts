import type { Component } from "./components";
import type { Anchor, Stated } from "./store/anchors";

const TICKET_ROLE = "ticket";
const CHANGE_ROLE = "change";
const OPEN = "open";
const TICKET_DONE: ReadonlySet<string> = new Set([
  "closed",
  "done",
  "completed",
  "canceled",
  "cancelled",
]);
const CHANGE_FINISHED: ReadonlySet<string> = new Set(["merged", "closed"]);
const TICKETS = "\u0000tickets";

const joinSeqs = (comp: Component, tickets: readonly Anchor[]) => {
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
  for (const { subject } of tickets) {
    parent.set(subject, TICKETS);
  }
  const joined = new Map<string, number>();
  for (const edge of comp.edges.toSorted(
    (left, right) => left.seq - right.seq
  )) {
    parent.set(find(edge.from), find(edge.to));
    for (const node of comp.nodes) {
      if (!joined.has(node) && find(node) === find(TICKETS)) {
        joined.set(node, edge.seq);
      }
    }
  }
  return joined;
};

export const isFinished = (
  comp: Component,
  states: ReadonlyMap<string, Stated>
) => {
  const stateOf = ({ subject }: Anchor) => states.get(subject)?.state ?? "";
  const seqOf = ({ subject }: Anchor) => states.get(subject)?.seq ?? 0;
  const tickets = comp.anchors.filter(({ role }) => role === TICKET_ROLE);
  const changes = comp.anchors.filter(({ role }) => role === CHANGE_ROLE);
  if (tickets.length === 0) {
    return (
      changes.length > 0 &&
      changes.every((anchor) => CHANGE_FINISHED.has(stateOf(anchor)))
    );
  }
  if (!tickets.every((anchor) => TICKET_DONE.has(stateOf(anchor)))) {
    return false;
  }
  const doneAt = Math.max(...tickets.map(seqOf));
  const joined = joinSeqs(comp, tickets);
  return !changes.some(
    (anchor) =>
      stateOf(anchor) === OPEN &&
      Math.max(joined.get(anchor.subject) ?? 0, seqOf(anchor)) > doneAt
  );
};
