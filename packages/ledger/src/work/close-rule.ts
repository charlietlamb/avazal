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

const joinSeqs = (comp: Component, tickets: readonly Anchor[]) => {
  const joined = new Map<string, number>();
  const edges = comp.edges.toSorted((left, right) => left.seq - right.seq);
  const [first] = edges;
  if (first === undefined) {
    return joined;
  }
  for (const { subject } of tickets) {
    joined.set(subject, first.seq);
  }

  const pending = new Map<string, string[]>();
  const defer = (node: string, neighbor: string) => {
    const neighbors = pending.get(node) ?? [];
    neighbors.push(neighbor);
    pending.set(node, neighbors);
  };
  const joinPending = (start: string, seq: number) => {
    const reached = [start];
    joined.set(start, seq);
    for (const node of reached) {
      for (const neighbor of pending.get(node) ?? []) {
        if (!joined.has(neighbor)) {
          joined.set(neighbor, seq);
          reached.push(neighbor);
        }
      }
      pending.delete(node);
    }
  };

  for (const { from, to, seq } of edges) {
    const fromJoined = joined.has(from);
    const toJoined = joined.has(to);
    if (!(fromJoined || toJoined)) {
      defer(from, to);
      defer(to, from);
    } else if (fromJoined !== toJoined) {
      joinPending(fromJoined ? to : from, seq);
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
  let doneAt = Number.NEGATIVE_INFINITY;
  for (const { subject } of tickets) {
    const status = states.get(subject);
    if (status === undefined || !TICKET_DONE.has(status.state)) {
      return false;
    }
    doneAt = Math.max(doneAt, status.seq);
  }
  const openChanges = changes.filter((anchor) => stateOf(anchor) === OPEN);
  if (openChanges.length === 0) {
    return true;
  }
  const joined = joinSeqs(comp, tickets);
  return !openChanges.some(
    (anchor) =>
      Math.max(joined.get(anchor.subject) ?? 0, seqOf(anchor)) > doneAt
  );
};
